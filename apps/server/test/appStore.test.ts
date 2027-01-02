import { generateKeyPairSync, randomUUID } from "node:crypto"
import { assert, describe, it } from "@effect/vitest"
import { accountToken, type PurchaseRefused, type UserId } from "@tact/api"
import { Effect, Layer } from "effect"
import { HttpServerRequest } from "effect/http"
import { readSignedByApple } from "../src/diamonds/appleSignature.ts"
import { appStore } from "../src/diamonds/appStore.ts"
import { Purse } from "../src/diamonds/Purse.ts"
import { Store } from "../src/diamonds/Store.ts"
import { APPLE_NEWS_PATH, appleNews } from "../src/diamonds/storeNews.ts"
import { APPLE_CERTIFICATES, THEIR_TIME } from "./appleCertificates.ts"
import { madeUpApple, signWith } from "./signLikeApple.ts"
import { phoneOf, startAccounts } from "./startAccounts.ts"

const APP = "app.under.test"
const apple = madeUpApple()
const store = Layer.succeed(Store, Store.selling({ appStore: appStore(APP, apple.root) }))

/** What Apple writes about a pack of seven that `buyer` paid for. */
const bought = (buyer: UserId, over: object = {}) => ({
  bundleId: APP,
  environment: "Sandbox",
  transactionId: randomUUID(),
  productId: "diamonds7",
  type: "Consumable",
  quantity: 1,
  appAccountToken: accountToken(buyer),
  signedDate: Date.now(),
  ...over,
})
type Bought = ReturnType<typeof bought>

const purchase = (record: object) => ({ _tag: "AppStore", signed: apple.sign(record) }) as const

const start = Effect.gen(function* () {
  const all = yield* startAccounts(undefined, false, store)
  const { phoneProof, purse, signInWith } = all
  const marek = (yield* signInWith(yield* phoneProof(phoneOf(1)))).me
  const ania = (yield* signInWith(yield* phoneProof(phoneOf(2)))).me
  const has = (who: { id: UserId }) => Effect.map(purse.look(who.id), ({ balance }) => balance)
  const refusal = (who: { id: UserId }, record: object) =>
    Effect.map(
      Effect.flip(purse.buy(who.id, purchase(record))),
      ({ reason }: PurchaseRefused) => reason,
    )
  /** Apple calls the server. */
  const post = (body: unknown) =>
    appleNews.pipe(
      Effect.map(({ status }) => status),
      Effect.provide(store),
      Effect.provideService(Purse, purse),
      Effect.provideService(
        HttpServerRequest.HttpServerRequest,
        HttpServerRequest.fromWeb(
          new Request(`https://tact${APPLE_NEWS_PATH}`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(body),
          }),
        ),
      ),
    )
  const tell = (notificationType: string, record: Bought) =>
    post({
      signedPayload: apple.sign({
        notificationType,
        signedDate: Date.now(),
        data: { bundleId: APP, signedTransactionInfo: apple.sign(record) },
      }),
    })
  return { ...all, marek, ania, has, refusal, post, tell }
})

describe("a purchase in the App Store", () => {
  it.effect("counts once, for whoever paid, also when someone else is signed in by then", () =>
    Effect.gen(function* () {
      const { ania, has, marek, purse } = yield* start
      assert.strictEqual((yield* purse.look(marek.id)).shop, "appStore")
      const record = bought(marek.id)
      assert.strictEqual((yield* purse.buy(marek.id, purchase(record))).balance, 7)
      assert.strictEqual((yield* purse.buy(marek.id, purchase(record))).balance, 7)
      const later = bought(marek.id, { productId: "diamonds15" })
      assert.strictEqual((yield* purse.buy(ania.id, purchase(later))).balance, 0)
      assert.strictEqual(yield* has(marek), 22)
    }),
  )

  it.effect("counts for nobody when it isn't one of ours", () =>
    Effect.gen(function* () {
      const { has, marek, purse, refusal } = yield* start
      const { appAccountToken: _, ...nobodys } = bought(marek.id)
      for (const record of [
        bought(marek.id, { bundleId: "another.app" }),
        bought(marek.id, { environment: "Xcode" }),
        bought(marek.id, { productId: "diamonds1000" }),
        bought(marek.id, { quantity: 2 }),
        bought(marek.id, { type: "Auto-Renewable Subscription" }),
        nobodys,
      ]) {
        assert.strictEqual(yield* refusal(marek, record), "unavailable")
      }
      const other = { _tag: "AppStore", signed: madeUpApple().sign(bought(marek.id)) } as const
      assert.strictEqual((yield* Effect.flip(purse.buy(marek.id, other))).reason, "unavailable")
      const free = { _tag: "StandIn", id: randomUUID(), pack: "diamonds7" } as const
      assert.strictEqual((yield* Effect.flip(purse.buy(marek.id, free))).reason, "unavailable")
      assert.strictEqual(yield* has(marek), 0)
    }),
  )

  it.effect("can't be used again by a new account after the first one was deleted", () =>
    Effect.gen(function* () {
      const { accounts, ania, count, has, marek, purse, refusal } = yield* start
      const record = bought(marek.id)
      yield* purse.buy(marek.id, purchase(record))
      yield* accounts.deleteAccount(marek.id)
      assert.strictEqual(yield* refusal(ania, record), "void")
      assert.strictEqual(yield* has(ania), 0)
      assert.strictEqual(yield* count("diamonds"), 0)
    }),
  )
})

describe("what Apple tells the server", () => {
  it.effect("gives the diamonds when the phone never sent the purchase", () =>
    Effect.gen(function* () {
      const { has, marek, purse, tell } = yield* start
      const record = bought(marek.id)
      assert.strictEqual(yield* tell("ONE_TIME_CHARGE", record), 200)
      assert.strictEqual(yield* has(marek), 7)
      yield* purse.buy(marek.id, purchase(record))
      assert.strictEqual(yield* has(marek), 7)
    }),
  )

  it.effect("takes back what is left after a refund, once and never below zero", () =>
    Effect.gen(function* () {
      const { has, marek, purse, refusal, tell } = yield* start
      const record = bought(marek.id)
      const other = bought(marek.id)
      yield* purse.buy(marek.id, purchase(record))
      yield* purse.buy(marek.id, purchase(other))
      for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])
        yield* purse.pay(marek.id, `note ${n}`)
      assert.strictEqual(yield* has(marek), 2)
      const refunded = { ...record, revocationDate: Date.now() }
      assert.strictEqual(yield* tell("REFUND", refunded), 200)
      assert.strictEqual(yield* has(marek), 0)
      yield* purse.buy(marek.id, purchase(bought(marek.id)))
      yield* tell("REFUND", refunded)
      assert.strictEqual(yield* has(marek), 7)
      assert.strictEqual(yield* refusal(marek, refunded), "void")
      yield* tell("REFUND_REVERSED", record)
      yield* tell("REFUND_REVERSED", record)
      assert.strictEqual(yield* has(marek), 9)
    }),
  )

  it.effect("also when the refund is heard of before the purchase", () =>
    Effect.gen(function* () {
      const { has, marek, refusal, tell } = yield* start
      const record = bought(marek.id)
      yield* tell("REFUND", record)
      // An old record, from before the refund.
      assert.strictEqual(yield* refusal(marek, record), "void")
      yield* tell("ONE_TIME_CHARGE", record)
      assert.strictEqual(yield* has(marek), 0)
      yield* tell("REFUND_REVERSED", record)
      assert.strictEqual(yield* has(marek), 7)
    }),
  )

  it.effect("is only believed when Apple signed it, and the rest is let pass", () =>
    Effect.gen(function* () {
      const { has, marek, post, tell } = yield* start
      const record = bought(marek.id)
      assert.strictEqual(yield* post({}), 400)
      assert.strictEqual(yield* post({ signedPayload: "a.b.c" }), 400)
      const signedPayload = madeUpApple().sign({
        notificationType: "ONE_TIME_CHARGE",
        data: { signedTransactionInfo: apple.sign(record) },
      })
      assert.strictEqual(yield* post({ signedPayload }), 400)
      assert.strictEqual(
        yield* post({ signedPayload: apple.sign({ notificationType: "TEST" }) }),
        200,
      )
      assert.strictEqual(yield* tell("CONSUMPTION_REQUEST", record), 200)
      assert.strictEqual(yield* has(marek), 0)
    }),
  )
})

describe("a signature", () => {
  const failure = (signed: string, root?: string) =>
    readSignedByApple(signed, root).then(
      () => "none",
      (error: Error) => error.message,
    )

  it("needs Apple's marks in both certificates, and nothing changed after it", async () => {
    const plain = "basicConstraints=critical,CA:"
    for (const over of [{ signer: `${plain}FALSE\n` }, { middle: `${plain}TRUE\n` }]) {
      const other = madeUpApple(over)
      assert.strictEqual(
        await failure(other.sign({}), other.root),
        "The certificates are not Apple's",
      )
    }
    const [head, , signature] = apple.sign({ quantity: 1 }).split(".")
    const body = Buffer.from(JSON.stringify({ quantity: 40 })).toString("base64url")
    assert.strictEqual(
      await failure(`${head}.${body}.${signature}`, apple.root),
      "The signature is wrong",
    )
    const expired = apple.sign({ signedDate: Date.now() + 90 * 86_400_000 })
    assert.strictEqual(await failure(expired, apple.root), "The certificates are not Apple's")
  })

  it("with Apple's real certificates needs Apple's key too", async () => {
    const { privateKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" })
    const signed = signWith(privateKey, APPLE_CERTIFICATES, { signedDate: THEIR_TIME })
    // So the certificates themselves are fine.
    assert.strictEqual(await failure(signed), "The signature is wrong")
  })
})
