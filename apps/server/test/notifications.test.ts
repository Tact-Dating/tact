import { assert, describe, it } from "@effect/vitest"
import {
  type ChatNews,
  type Language,
  type Notify,
  type PushAddress,
  REMINDER,
  UserId,
} from "@tact/api"
import { Context, Effect, Layer, Option, Redacted } from "effect"
import { HttpClient, HttpClientResponse } from "effect/http"
import { SqlClient } from "effect/sql"
import { TestClock } from "effect/testing"
import { ChatDirectory } from "../src/chat/ChatDirectory.ts"
import { type DateNews, dateLine, remindAt } from "../src/notifications/dateNews.ts"
import { Notifications } from "../src/notifications/Notifications.ts"
import { Pushes } from "../src/notifications/Pushes.ts"
import { type PushResult, PushService } from "../src/notifications/PushService.ts"
import { tellAgain } from "../src/notifications/tellLate.ts"
import { newChatId } from "../src/region.ts"
import { startAccounts } from "./startAccounts.ts"
import { startFeed } from "./startFeed.ts"

interface Call {
  readonly url: string
  readonly pass: string | undefined
  readonly body: string
  /** When Apple stops trying. */
  readonly expires: string | undefined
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
        calls.push({
          url: request.url,
          pass: request.headers.authorization,
          body: text,
          expires: request.headers["apns-expiration"],
        })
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

describe("sending about a date", () => {
  const reminder: DateNews = {
    kind: "reminder",
    startsAt: 3_600_000,
    other: UserId.make("eu_user_a0000000-0000-4000-8000-000000000001"),
  }

  it.effect("comes never after it, and says that it is a reminder but not of what", () =>
    Effect.gen(function* () {
      const { calls, service } = yield* startService((url) =>
        url.includes("oauth2") ? [200, { access_token: "a-pass" }] : [200],
      )
      yield* TestClock.setTime(600_000)
      yield* service.send(iphone, "A date", reminder)
      assert.strictEqual(calls[0]?.expires, "3600")
      assert.deepStrictEqual(JSON.parse(calls[0]?.body ?? ""), {
        aps: { alert: { body: "A date" }, sound: "default" },
        about: REMINDER,
      })
      yield* service.send(android, "A date", reminder)
      const { message } = JSON.parse(calls.at(-1)?.body ?? "")
      assert.strictEqual(message.android.ttl, "3000s")
      assert.deepStrictEqual(message.data, { about: REMINDER })
      yield* service.send(iphone, "No date", { ...reminder, kind: "cancelled" })
      assert.notProperty(JSON.parse(calls.at(-1)?.body ?? ""), "about")
    }).pipe(Effect.scoped),
  )
})

describe("the line about a date", () => {
  const at = (time: string) => Date.parse(time)
  const line = (language: Language, kind: DateNews["kind"], startsAt: string, now: string) =>
    dateLine(
      language,
      {
        kind,
        startsAt: at(startsAt),
        other: UserId.make("eu_user_a0000000-0000-4000-8000-000000000001"),
      },
      at(now),
    )

  it("says the day and time as in Warsaw", () => {
    const evening = "2026-12-30T19:00+01:00"
    const noon = "2026-12-30T16:00+01:00"
    const sayAll = (kind: DateNews["kind"], startsAt: string, now: string) =>
      (["en", "pl", "uk", "ru", "de", "es"] as const).map((each) => line(each, kind, startsAt, now))
    assert.deepStrictEqual(sayAll("reminder", evening, noon), [
      "You have a date today at 19:00. Still on?",
      "Masz randkę dzisiaj o 19:00. Nadal aktualne?",
      "У тебе побачення сьогодні о 19:00. Усе в силі?",
      "У тебя свидание сегодня в 19:00. Всё в силе?",
      "Du hast heute um 19:00 Uhr ein Date. Bleibt es dabei?",
      "Tienes una cita hoy a las 19:00. ¿Sigue en pie?",
    ])
    assert.deepStrictEqual(sayAll("cancelled", "2027-01-03T11:30+01:00", noon), [
      "Your date on 3 January at 11:30 is cancelled.",
      "Randka 3 stycznia o 11:30 jest odwołana.",
      "Побачення 3 січня об 11:30 скасовано.",
      "Свидание 3 января в 11:30 отменено.",
      "Dein Date am 3. Januar um 11:30 Uhr ist abgesagt.",
      "Se ha cancelado tu cita: el 3 de enero a las 11:30.",
    ])
    assert.strictEqual(
      line("en", "reminder", "2027-01-01T08:30+01:00", "2026-12-31T20:00+01:00"),
      "You have a date tomorrow at 8:30. Still on?",
    )
  })

  it("comes three hours before, or at 20:00 the evening before a morning", () => {
    const reminds = (startsAt: string) => new Date(remindAt(at(startsAt))).toISOString()
    assert.strictEqual(reminds("2026-12-30T19:00+01:00"), "2026-12-30T15:00:00.000Z")
    assert.strictEqual(reminds("2026-12-30T12:00+01:00"), "2026-12-30T08:00:00.000Z")
    assert.strictEqual(reminds("2026-12-30T11:30+01:00"), "2026-12-29T19:00:00.000Z")
    // The clocks change in between.
    assert.strictEqual(reminds("2027-03-28T10:00+02:00"), "2027-03-27T19:00:00.000Z")
    assert.strictEqual(reminds("2027-10-31T10:00+01:00"), "2027-10-30T18:00:00.000Z")
  })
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

describe("sending without a key", () => {
  it.effect("is off, which no other try would change", () =>
    Effect.gen(function* () {
      const { sql } = yield* startAccounts()
      const calls: Array<Call> = []
      const none = PushService.layer({ apple: Option.none(), google: Option.none() })
      const services = yield* Layer.build(
        none.pipe(
          Layer.provide([fakeHttp(calls, () => [200]), Layer.succeed(SqlClient.SqlClient, sql)]),
        ),
      )
      const service = Context.get(services, PushService)
      assert.strictEqual(yield* service.send(iphone, "New message"), "off")
      assert.strictEqual(yield* service.send(android, "New message"), "off")
      assert.lengthOf(calls, 0)
    }).pipe(Effect.scoped),
  )
})

/** What an inbox says about a chat with something new. */
const unread = {
  unread: 1,
  newest: 1,
  isNew: false,
  yourTurn: true,
  silence: null,
  saidGoodbye: false,
  date: null,
  changedAt: 0,
  endsAt: null,
}

describe("telling someone about a message", () => {
  const start = Effect.gen(function* () {
    const all = yield* startFeed
    const { sql } = all
    const told: Array<string> = []
    let result: PushResult = "sent"
    const service = Layer.succeed(PushService, {
      send: ({ token }, line) =>
        Effect.sync(() => {
          told.push(`${token}: ${line}`)
          return result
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
    const answerWith = (next: PushResult) => {
      result = next
    }
    const late = { to: ania.id, chat: chat.id, sessionId, date: null }
    /** One more try. Answers with the seconds until the next, or null when there is none. */
    const again = Effect.fnUntraced(function* (
      attempts: number,
      news: Partial<ChatNews> | null = {},
      date: DateNews | null = null,
    ) {
      told.length = 0
      const waits: Array<number> = []
      yield* tellAgain(
        {
          attempts,
          body: { ...late, date },
          retry: (options) => {
            waits.push(options?.delaySeconds ?? 0)
          },
        },
        () => Effect.succeed(news && { ...unread, id: chat.id, ...news }),
      ).pipe(Effect.provideService(Pushes, pushes))
      return { told: [...told], wait: waits[0] ?? null }
    })
    return {
      ...all,
      again,
      ania,
      answerWith,
      chat,
      late,
      notifications,
      phone,
      pushes,
      sessionId,
      tell,
      told,
    }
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
      const { answerWith, count, marek, notifications, phone, sessionId, sql, tell } = yield* start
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
      answerWith("gone")
      assert.lengthOf(yield* tell(), 1)
      assert.deepStrictEqual(yield* tell(), [])

      yield* phone()
      yield* sql`DELETE FROM "session" WHERE "id" = ${sessionId}`
      assert.strictEqual(yield* count("push_addresses"), 1)
    }).pipe(Effect.scoped),
  )

  it.effect("tells about a date without a name, also when the chat is over", () =>
    Effect.gen(function* () {
      const { ania, chat, marek, notifications, now, phone, pushes, sql, told } = yield* start
      yield* phone()
      const date = {
        kind: "cancelled",
        startsAt: (yield* now) + 3_600_000,
        other: marek.id,
      } as const
      const tellOfDate = Effect.gen(function* () {
        told.length = 0
        yield* pushes.aboutDate(ania.id, chat.id, date)
        return told.length
      })
      yield* notifications.setNotify(ania.id, "withName")
      yield* sql`DELETE FROM chats`
      assert.strictEqual(yield* tellOfDate, 1)
      assert.notInclude(told[0], "Marek")
      // They ended it themselves.
      yield* sql`INSERT INTO blocks (user_id, blocked_id, blocked_at)
        VALUES (${ania.id}, ${marek.id}, 0)`
      assert.strictEqual(yield* tellOfDate, 0)
      yield* sql`UPDATE blocks SET user_id = ${marek.id}, blocked_id = ${ania.id}`
      assert.strictEqual(yield* tellOfDate, 1)
      yield* notifications.setNotify(ania.id, "nothing")
      assert.strictEqual(yield* tellOfDate, 0)
      yield* notifications.setNotify(ania.id, "onlyNew")
      yield* TestClock.adjust("1 hour")
      assert.strictEqual(yield* tellOfDate, 0)
    }).pipe(Effect.scoped),
  )

  it.effect("tries again about a date only while it is still true", () =>
    Effect.gen(function* () {
      const { again, answerWith, marek, now, phone } = yield* start
      yield* phone()
      answerWith("failed")
      const startsAt = (yield* now) + 3_600_000
      const tries = (kind: DateNews["kind"], news: Partial<ChatNews> | null) =>
        Effect.map(again(1, news, { kind, startsAt, other: marek.id }), ({ wait }) => wait !== null)
      assert.isTrue(yield* tries("reminder", { date: { startsAt, asks: "stillOn" } }))
      assert.isFalse(yield* tries("reminder", { date: { startsAt, asks: null } }))
      assert.isFalse(yield* tries("reminder", null))
      assert.isTrue(yield* tries("cancelled", {}))
      assert.isTrue(yield* tries("cancelled", null))
      assert.isTrue(yield* tries("cancelled", { unread: 0, saidGoodbye: true }))
      assert.isFalse(yield* tries("cancelled", { unread: 0 }))
      yield* TestClock.adjust("1 hour")
      assert.isFalse(yield* tries("cancelled", null))
    }).pipe(Effect.scoped),
  )

  it.effect("names the phones that are worth another try", () =>
    Effect.gen(function* () {
      const { ania, answerWith, chat, late, phone, pushes } = yield* start
      yield* phone()
      const newMessage = pushes.newMessage(ania.id, chat.id)
      assert.deepStrictEqual(yield* newMessage, [])
      answerWith("off")
      assert.deepStrictEqual(yield* newMessage, [])
      answerWith("failed")
      assert.deepStrictEqual(yield* newMessage, [late])
      answerWith("gone")
      assert.deepStrictEqual(yield* newMessage, [])
    }).pipe(Effect.scoped),
  )

  it.effect("tries again after longer and longer pauses, and then gives up", () =>
    Effect.gen(function* () {
      const { again, answerWith, phone } = yield* start
      yield* phone()
      answerWith("failed")
      const told = ["phone: New message"]
      assert.deepStrictEqual(yield* again(1), { told, wait: 5 * 60 })
      assert.deepStrictEqual(yield* again(2), { told, wait: 15 * 60 })
      assert.deepStrictEqual(yield* again(3), { told, wait: 30 * 60 })
      assert.deepStrictEqual(yield* again(4), { told, wait: null })
      answerWith("sent")
      assert.deepStrictEqual(yield* again(1), { told, wait: null })
    }).pipe(Effect.scoped),
  )

  it.effect("tries again only while there is something to tell, and only on that phone", () =>
    Effect.gen(function* () {
      const { again, ania, answerWith, marek, notifications, phone, sessionId, sql } = yield* start
      yield* phone()
      answerWith("failed")
      const quiet = { told: [], wait: null }
      assert.deepStrictEqual(yield* again(1, { unread: 0 }), quiet)
      assert.deepStrictEqual(yield* again(1, null), quiet)

      // Another phone of the same person was told the first time.
      yield* sql`UPDATE "session" SET "userId" = ${ania.id} WHERE "userId" = ${marek.id}`
      const [other] = yield* sql`SELECT "id" FROM "session" WHERE "id" <> ${sessionId}
        AND "userId" = ${ania.id}`
      yield* notifications.setAddress(String(other?.id), {
        platform: "android",
        token: "tablet",
        language: "en",
      })
      assert.deepStrictEqual((yield* again(1)).told, ["phone: New message"])

      yield* notifications.setNotify(ania.id, "nothing")
      assert.deepStrictEqual(yield* again(1), quiet)
      yield* notifications.setNotify(ania.id, "onlyNew")
      yield* sql`DELETE FROM chats`
      assert.deepStrictEqual(yield* again(1), quiet)
    }).pipe(Effect.scoped),
  )
})
