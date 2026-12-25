import { assert, describe, it } from "@effect/vitest"
import type { Notify, PushAddress } from "@tact/api"
import { Context, Effect, Layer, Option, Redacted } from "effect"
import { HttpClient, HttpClientResponse } from "effect/http"
import { SqlClient } from "effect/sql"
import { TestClock } from "effect/testing"
import { ChatDirectory } from "../src/chat/ChatDirectory.ts"
import { Notifications } from "../src/notifications/Notifications.ts"
import { Pushes } from "../src/notifications/Pushes.ts"
import { PushService } from "../src/notifications/PushService.ts"
import { newChatId } from "../src/region.ts"
import { startAccounts } from "./startAccounts.ts"
import { startFeed } from "./startFeed.ts"

interface Call {
  readonly url: string
  readonly pass: string | undefined
  readonly body: string
}
type Answer = readonly [status: number, body?: object]

/** Stands for Apple and Google. */
const fakeHttp = (calls: Array<Call>, answer: (url: string) => Answer) =>
  Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make((request) =>
      Effect.sync(() => {
        const { body } = request
        const text = body._tag === "Uint8Array" ? new TextDecoder().decode(body.body) : ""
        calls.push({ url: request.url, pass: request.headers.authorization, body: text })
        const [status, content] = answer(request.url)
        const said = content === undefined ? null : JSON.stringify(content)
        return HttpClientResponse.fromWeb(request, new Response(said, { status }))
      }),
    ),
  )

const pem = async (algorithm: EcKeyGenParams | RsaHashedKeyGenParams) => {
  const keys = (await crypto.subtle.generateKey(algorithm, true, [
    "sign",
    "verify",
  ])) as CryptoKeyPair
  const key = await crypto.subtle.exportKey("pkcs8", keys.privateKey)
  const text = Buffer.from(key).toString("base64")
  return {
    text: `-----BEGIN PRIVATE KEY-----\n${text}\n-----END PRIVATE KEY-----\n`,
    keys,
  }
}

const startService = (answer: (url: string) => Answer) =>
  Effect.gen(function* () {
    const { sql } = yield* startAccounts()
    const calls: Array<Call> = []
    const ec = yield* Effect.promise(() => pem({ name: "ECDSA", namedCurve: "P-256" }))
    const rsa = yield* Effect.promise(() =>
      pem({
        name: "RSASSA-PKCS1-v1_5",
        hash: "SHA-256",
        modulusLength: 2048,
        publicExponent: new Uint8Array([1, 0, 1]),
      }),
    )
    const keys = {
      apple: Option.some({
        key: Redacted.make(ec.text),
        keyId: "KEY",
        teamId: "TEAM",
        topic: "dating.tact",
      }),
      google: Option.some({
        project_id: "tact-test",
        client_email: "push@tact-test.example",
        private_key: rsa.text,
      }),
    }
    const service = Context.get(
      yield* Layer.build(
        PushService.layer(keys).pipe(
          Layer.provide([fakeHttp(calls, answer), Layer.succeed(SqlClient.SqlClient, sql)]),
        ),
      ),
      PushService,
    )
    return { calls, service, appleKeys: ec.keys }
  })

const iphone = { platform: "ios", token: "abc123" } as const
const android = { platform: "android", token: "def456" } as const

describe("sending through Apple", () => {
  it.effect("shows the line, with a pass that is used again and changes before it is too old", () =>
    Effect.gen(function* () {
      const { appleKeys, calls, service } = yield* startService(() => [200])
      assert.strictEqual(yield* service.send(iphone, "New message"), "sent")
      yield* TestClock.adjust("30 minutes")
      yield* service.send(iphone, "New message")
      yield* TestClock.adjust("11 minutes")
      yield* service.send(iphone, "New message")
      assert.strictEqual(calls[0]?.url, "https://api.push.apple.com/3/device/abc123")
      assert.deepStrictEqual(JSON.parse(calls[0]?.body ?? ""), {
        aps: { alert: { body: "New message" }, sound: "default" },
      })
      assert.strictEqual(calls[0]?.pass, calls[1]?.pass)
      assert.notStrictEqual(calls[1]?.pass, calls[2]?.pass)

      const [header = "", claims = "", signature = ""] = (calls[0]?.pass ?? "")
        .replace("Bearer ", "")
        .split(".")
      const read = (part: string) => JSON.parse(Buffer.from(part, "base64url").toString())
      assert.deepStrictEqual(read(header), { alg: "ES256", typ: "JWT", kid: "KEY" })
      assert.strictEqual(read(claims).iss, "TEAM")
      const genuine = yield* Effect.promise(() =>
        crypto.subtle.verify(
          { name: "ECDSA", hash: "SHA-256" },
          appleKeys.publicKey,
          Buffer.from(signature, "base64url"),
          new TextEncoder().encode(`${header}.${claims}`),
        ),
      )
      assert.isTrue(genuine)
    }).pipe(Effect.scoped),
  )

  it.effect("finds a phone with an app from Xcode, and knows when a phone is gone", () =>
    Effect.gen(function* () {
      let sandbox: Answer = [200]
      const { calls, service } = yield* startService((url) =>
        url.includes("sandbox") ? sandbox : [400, { reason: "BadDeviceToken" }],
      )
      assert.strictEqual(yield* service.send(iphone, "New message"), "sent")
      assert.lengthOf(calls, 2)
      sandbox = [410, { reason: "Unregistered" }]
      assert.strictEqual(yield* service.send(iphone, "New message"), "gone")
      sandbox = [503, { reason: "Shutdown" }]
      assert.strictEqual(yield* service.send(iphone, "New message"), "failed")
    }).pipe(Effect.scoped),
  )
})

describe("sending through Google", () => {
  it.effect("asks for a pass once, and knows when a phone is gone", () =>
    Effect.gen(function* () {
      let answer: Answer = [200, {}]
      const { calls, service } = yield* startService((url) =>
        url.includes("oauth2") ? [200, { access_token: "a-pass" }] : answer,
      )
      assert.strictEqual(yield* service.send(android, "New message"), "sent")
      assert.strictEqual(yield* service.send(android, "New message"), "sent")
      assert.lengthOf(calls, 3)
      const sent = calls[1]
      assert.strictEqual(
        sent?.url,
        "https://fcm.googleapis.com/v1/projects/tact-test/messages:send",
      )
      assert.strictEqual(sent?.pass, "Bearer a-pass")
      assert.deepInclude(JSON.parse(sent?.body ?? "").message, {
        token: "def456",
        notification: { title: "New message" },
      })
      answer = [404, { error: { details: [{ errorCode: "UNREGISTERED" }] } }]
      assert.strictEqual(yield* service.send(android, "New message"), "gone")
      answer = [404, { error: { message: "No such project" } }]
      assert.strictEqual(yield* service.send(android, "New message"), "failed")
    }).pipe(Effect.scoped),
  )
})

describe("telling someone about a message", () => {
  const start = Effect.gen(function* () {
    const all = yield* startFeed
    const { sql } = all
    const told: Array<string> = []
    let gone = false
    const service = Layer.succeed(PushService, {
      send: ({ token }, line) =>
        Effect.sync(() => {
          told.push(`${token}: ${line}`)
          return gone ? "gone" : "sent"
        }),
    })
    const services = yield* Layer.build(
      Layer.mergeAll(Pushes.layer, Notifications.layer, ChatDirectory.layer).pipe(
        Layer.provide([service, Layer.succeed(SqlClient.SqlClient, sql)]),
      ),
    )
    const notifications = Context.get(services, Notifications)
    const pushes = Context.get(services, Pushes)
    const ania = yield* all.join("woman", ["man"])
    const chat = { id: newChatId(), people: [ania, all.marek] as const }
    const now = yield* all.now
    yield* Context.get(services, ChatDirectory).add(chat, now, now + 60_000)
    const sessions = yield* sql`SELECT "id" FROM "session" WHERE "userId" = ${ania.id}`
    const sessionId = String(sessions[0]?.id)
    const phone = (over: Partial<PushAddress> = {}) =>
      notifications.setAddress(sessionId, {
        platform: "ios",
        token: "phone",
        language: "en",
        ...over,
      })
    /** What their phones show when the other person writes. */
    const tell = Effect.fnUntraced(function* (notify?: Notify) {
      if (notify !== undefined) yield* notifications.setNotify(ania.id, notify)
      told.length = 0
      yield* pushes.newMessage(ania.id, chat.id)
      return [...told]
    })
    const lose = () => {
      gone = true
    }
    return { ...all, ania, lose, notifications, phone, sessionId, tell }
  })

  it.effect("says only that it's new, until they choose something else", () =>
    Effect.gen(function* () {
      const { ania, notifications, phone, sql, tell } = yield* start
      assert.deepStrictEqual(yield* tell(), [])
      yield* phone()
      assert.strictEqual(yield* notifications.notify(ania.id), "onlyNew")
      assert.deepStrictEqual(yield* tell(), ["phone: New message"])
      assert.deepStrictEqual(yield* tell("withName"), ["phone: New message from Marek"])
      yield* phone({ language: "pl" })
      assert.deepStrictEqual(yield* tell(), ["phone: Nowa wiadomość: Marek"])
      yield* sql`UPDATE chats SET name_a = 'Friday Cushion', name_b = 'Friday Cushion'`
      assert.deepStrictEqual(yield* tell(), ["phone: Nowa wiadomość: Piątkowa Poduszka"])
      assert.deepStrictEqual(yield* tell("nothing"), [])
    }).pipe(Effect.scoped),
  )

  it.effect("stays quiet while they can't open their chats", () =>
    Effect.gen(function* () {
      const { accounts, ania, phone, sql, tell } = yield* start
      yield* phone()
      yield* accounts.askForFaceCheck(ania.id)
      assert.deepStrictEqual(yield* tell(), [])
      yield* accounts.takeBackFaceCheck(ania.id)
      assert.lengthOf(yield* tell(), 1)
      yield* accounts.withdrawConsent(yield* accounts.look(ania.id))
      assert.deepStrictEqual(yield* tell(), [])
      yield* sql`UPDATE consents SET withdrawn_at = NULL WHERE user_id = ${ania.id}`
      assert.lengthOf(yield* tell(), 1)
      yield* sql`UPDATE profiles SET closed_by = 'a decision' WHERE user_id = ${ania.id}`
      assert.deepStrictEqual(yield* tell(), [])
    }).pipe(Effect.scoped),
  )

  it.effect("forgets a phone that is gone, signed out or used by someone else", () =>
    Effect.gen(function* () {
      const { count, lose, marek, notifications, phone, sessionId, sql, tell } = yield* start
      yield* phone()
      yield* phone({ token: "new phone" })
      assert.strictEqual(yield* count("push_addresses"), 1)

      const [other] = yield* sql`SELECT "id" FROM "session" WHERE "userId" = ${marek.id}`
      yield* notifications.setAddress(String(other?.id), {
        platform: "ios",
        token: "new phone",
        language: "en",
      })
      assert.deepStrictEqual(yield* tell(), [])

      yield* phone()
      yield* sql`UPDATE "session" SET "expiresAt" = '2020-01-01T00:00:00.000Z' WHERE "id" = ${sessionId}`
      assert.deepStrictEqual(yield* tell(), [])
      yield* sql`UPDATE "session" SET "expiresAt" = '2099-01-01T00:00:00.000Z' WHERE "id" = ${sessionId}`
      lose()
      assert.lengthOf(yield* tell(), 1)
      assert.deepStrictEqual(yield* tell(), [])

      yield* phone()
      yield* sql`DELETE FROM "session" WHERE "id" = ${sessionId}`
      assert.strictEqual(yield* count("push_addresses"), 1)
    }).pipe(Effect.scoped),
  )
})
