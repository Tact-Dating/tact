import { randomUUID } from "node:crypto"
import { assert, describe, it } from "@effect/vitest"
import { accountToken, type UserId } from "@tact/api"
import { Effect, Layer, Redacted, Ref } from "effect"
import { HttpClient, HttpClientResponse } from "effect/http"
import { SqlClient } from "effect/sql"
import { playStore } from "../src/diamonds/playStore.ts"
import { Store } from "../src/diamonds/Store.ts"
import { phoneOf, startAccounts } from "./startAccounts.ts"

const APP = "app.under.test"
const ROOT = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${APP}/purchases`

/** What Google writes about a pack of seven that `buyer` paid for. */
const bought = (buyer: UserId, over: object = {}, details: object = {}) => ({
  kind: "androidpublisher#productPurchaseV2",
  purchaseStateContext: { purchaseState: "PURCHASED" },
  obfuscatedExternalAccountId: accountToken(buyer),
  productLineItem: [
    {
      productId: "diamonds7",
      productOfferDetails: {
        quantity: 1,
        consumptionState: "CONSUMPTION_STATE_YET_TO_BE_CONSUMED",
        ...details,
      },
    },
  ],
  ...over,
})

const purchase = (token: string) => ({ _tag: "PlayStore", token }) as const

const start = Effect.gen(function* () {
  const { privateKey } = (yield* Effect.promise(() =>
    crypto.subtle.generateKey(
      {
        name: "RSASSA-PKCS1-v1_5",
        hash: "SHA-256",
        modulusLength: 2048,
        publicExponent: new Uint8Array([1, 0, 1]),
      },
      true,
      ["sign", "verify"],
    ),
  )) as CryptoKeyPair
  const key = Buffer.from(
    yield* Effect.promise(() => crypto.subtle.exportKey("pkcs8", privateKey)),
  ).toString("base64")

  const records = new Map<string, object>()
  const consumed: Array<string> = []
  /** Each list is a page. */
  const refunds = yield* Ref.make<ReadonlyArray<ReadonlyArray<string>>>([[]])
  const isDown = yield* Ref.make(false)
  let passes = 0

  /** Stands for Google. */
  const answer = (
    method: string,
    url: URL,
    down: boolean,
    pages: ReadonlyArray<ReadonlyArray<string>>,
  ) => {
    const path = url.origin + url.pathname
    if (path === "https://oauth2.googleapis.com/token") {
      passes += 1
      return Response.json({ access_token: "the pass" })
    }
    if (down) return new Response(null, { status: 503 })
    const sold = /\/products\/(\w+)\/tokens\/(.+):consume$/.exec(path)
    if (method === "POST" && sold !== null) {
      consumed.push(`${sold[1]} ${decodeURIComponent(sold[2] ?? "")}`)
      return new Response(null, { status: 200 })
    }
    if (path === `${ROOT}/voidedpurchases`) {
      const page = Number(url.searchParams.get("token") ?? 0)
      const tokens = pages[page] ?? []
      return Response.json({
        // Google leaves out what is empty.
        ...(tokens.length > 0 && {
          voidedPurchases: tokens.map((purchaseToken) => ({ purchaseToken, voidedReason: 1 })),
        }),
        ...(page + 1 < pages.length && { tokenPagination: { nextPageToken: String(page + 1) } }),
      })
    }
    const record = path.startsWith(`${ROOT}/productsv2/tokens/`)
      ? records.get(decodeURIComponent(path.slice(`${ROOT}/productsv2/tokens/`.length)))
      : undefined
    return record === undefined ? new Response(null, { status: 404 }) : Response.json(record)
  }
  const http = HttpClient.make((request, url) =>
    Effect.gen(function* () {
      const isPass = url.hostname === "oauth2.googleapis.com"
      if (!isPass) assert.strictEqual(request.headers.authorization, "Bearer the pass")
      const response = answer(request.method, url, yield* Ref.get(isDown), yield* Ref.get(refunds))
      return HttpClientResponse.fromWeb(request, response)
    }),
  )

  // It needs the database, which only exists after the accounts are started.
  const { sql: passesSql } = yield* startAccounts()
  const google = yield* playStore(
    APP,
    Redacted.make({ client_email: "tact@test", private_key: key }),
  ).pipe(
    Effect.provideService(HttpClient.HttpClient, http),
    Effect.provideService(SqlClient.SqlClient, passesSql),
  )
  const all = yield* startAccounts(
    undefined,
    false,
    Layer.succeed(Store, Store.selling({ google })),
  )
  const { phoneProof, purse, signInWith } = all
  const marek = (yield* signInWith(yield* phoneProof(phoneOf(1)))).me
  const ania = (yield* signInWith(yield* phoneProof(phoneOf(2)))).me
  /** Google keeps a purchase under its token. The real ones have dots and dashes in them. */
  const pay = (record: object) => {
    const token = `a.b/c-${randomUUID()}`
    records.set(token, record)
    return token
  }
  return {
    ...all,
    marek,
    ania,
    pay,
    records,
    consumed,
    refunds,
    isDown,
    passes: () => passes,
    has: (who: { id: UserId }) => Effect.map(purse.look(who.id), ({ balance }) => balance),
    refusal: (who: { id: UserId }, token: string) =>
      Effect.map(Effect.flip(purse.buy(who.id, purchase(token))), ({ reason }) => reason),
  }
})

describe("a purchase in Google Play", () => {
  it.effect("counts once, for whoever paid, and Google hears that it counted", () =>
    Effect.gen(function* () {
      const { ania, consumed, has, marek, passes, pay, purse, records } = yield* start
      const { playStore, shop } = yield* purse.look(marek.id)
      assert.deepStrictEqual({ playStore, shop }, { playStore: true, shop: "closed" })
      const token = pay(bought(marek.id))
      assert.strictEqual((yield* purse.buy(ania.id, purchase(token))).balance, 0)
      assert.strictEqual(yield* has(marek), 7)
      assert.deepStrictEqual(consumed, [`diamonds7 ${token}`])
      records.set(token, bought(marek.id, {}, { consumptionState: "CONSUMPTION_STATE_CONSUMED" }))
      assert.strictEqual((yield* purse.buy(marek.id, purchase(token))).balance, 7)
      assert.strictEqual(consumed.length, 1)
      assert.strictEqual(passes(), 1)
    }),
  )

  it.effect("counts for nobody while it isn't paid, or when it isn't one of ours", () =>
    Effect.gen(function* () {
      const { consumed, has, isDown, marek, pay, purse, refusal } = yield* start
      const { obfuscatedExternalAccountId: _, ...nobodys } = bought(marek.id)
      const [line] = bought(marek.id).productLineItem
      for (const record of [
        bought(marek.id, { purchaseStateContext: { purchaseState: "PENDING" } }),
        bought(marek.id, {}, { quantity: 2 }),
        bought(marek.id, { productLineItem: [{ ...line, productId: "diamonds1000" }] }),
        bought(marek.id, { productLineItem: [line, line] }),
        nobodys,
      ]) {
        assert.strictEqual(yield* refusal(marek, pay(record)), "unavailable")
      }
      assert.strictEqual(yield* refusal(marek, "made up"), "unavailable")
      const cancelled = { purchaseStateContext: { purchaseState: "CANCELLED" } }
      assert.strictEqual(yield* refusal(marek, pay(bought(marek.id, cancelled))), "void")
      const apples = { _tag: "AppStore", signed: "a.b.c" } as const
      assert.strictEqual((yield* Effect.flip(purse.buy(marek.id, apples))).reason, "unavailable")
      assert.deepStrictEqual(consumed, [])
      const good = pay(bought(marek.id))
      yield* Ref.set(isDown, true)
      assert.strictEqual(yield* refusal(marek, good), "unavailable")
      yield* Ref.set(isDown, false)
      yield* purse.buy(marek.id, purchase(good))
      assert.strictEqual(yield* has(marek), 7)
    }),
  )

  it.effect("isn't finished when the account that paid is gone, so the money goes back", () =>
    Effect.gen(function* () {
      const { accounts, ania, consumed, has, marek, pay, refusal } = yield* start
      const token = pay(bought(marek.id))
      yield* accounts.deleteAccount(marek.id)
      assert.strictEqual(yield* refusal(ania, token), "void")
      assert.strictEqual(yield* has(ania), 0)
      assert.deepStrictEqual(consumed, [])
    }),
  )
})

describe("refunds in Google Play", () => {
  it.effect("are asked for with the hourly jobs, and take back what is left once", () =>
    Effect.gen(function* () {
      const { ania, cleanUp, has, marek, pay, purse, records, refunds } = yield* start
      const first = pay(bought(marek.id))
      const second = pay(bought(marek.id))
      const anias = pay(bought(ania.id))
      yield* purse.buy(marek.id, purchase(first))
      yield* purse.buy(marek.id, purchase(second))
      yield* purse.buy(ania.id, purchase(anias))
      for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 9]) yield* purse.pay(marek.id, `note ${n}`)
      // Google forgets old purchases, but we know whose it was.
      records.delete(first)
      yield* Ref.set(refunds, [["from before"], [first]])
      yield* cleanUp.run
      assert.strictEqual(yield* has(marek), 0)
      yield* purse.buy(marek.id, purchase(pay(bought(marek.id))))
      yield* cleanUp.run
      assert.strictEqual(yield* has(marek), 7)
      assert.strictEqual(yield* has(ania), 7)
      // The phone may still send it, and that gives nothing back.
      records.set(first, bought(marek.id))
      yield* purse.buy(marek.id, purchase(first))
      assert.strictEqual(yield* has(marek), 7)
    }),
  )

  it.effect("also count when the server hears of the purchase only after that", () =>
    Effect.gen(function* () {
      const { has, marek, pay, purse, refunds, refusal } = yield* start
      const token = pay(bought(marek.id))
      yield* Ref.set(refunds, [[token]])
      yield* purse.askForRefunds
      assert.strictEqual(yield* refusal(marek, token), "void")
      assert.strictEqual(yield* has(marek), 0)
    }),
  )

  it.effect("fail loudly when Google can't be asked", () =>
    Effect.gen(function* () {
      const { isDown, purse } = yield* start
      yield* Ref.set(isDown, true)
      assert.strictEqual((yield* Effect.exit(purse.askForRefunds))._tag, "Failure")
    }),
  )
})
