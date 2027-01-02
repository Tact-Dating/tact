import { readdirSync, readFileSync } from "node:fs"
import { SqliteClient } from "@effect/sql-sqlite-node"
import { assert, describe, it } from "@effect/vitest"
import {
  type Badge,
  CHAT_PHOTOS_A_DAY,
  type ChatEvent,
  ChatId,
  type ChatNews,
  type ChatStatus,
  CLIPS_A_DAY,
  DATES_A_DAY,
  DateId,
  MESSAGES_AT_ONCE,
  type Message,
  MessageId,
  type Person,
  UserId,
} from "@tact/api"
import { Clock, Context, Duration, Effect, Exit, Fiber, Layer, Redacted, Ref } from "effect"
import { SqlClient } from "effect/sql"
import { TestClock } from "effect/testing"
import { ChatCopies, COPIES_SINCE_CONSENT, COPIES_STAY } from "../src/chat/ChatCopies.ts"
import { ChatDirectory, type NewChat, type Standing } from "../src/chat/ChatDirectory.ts"
import { ChatFiles } from "../src/chat/ChatFiles.ts"
import {
  AllChats,
  CHAT_LIFETIME,
  type ChatAction,
  ChatHost,
  ChatRoom,
  CLIP_PART,
  type CopiedMessage,
  Inboxes,
  type NewChatClip,
  type NewChatPhoto,
  Phones,
  STOPPED_AT_MOST,
} from "../src/chat/ChatRoom.ts"
import { CopyFiles } from "../src/chat/CopyFiles.ts"
import { readCopyKeys, seal, unseal } from "../src/chat/copyKeys.ts"
import { type ScoreNote, Scores } from "../src/feed/Scores.ts"
import type { DateNews } from "../src/notifications/dateNews.ts"
import { Badges } from "../src/profiles/Badges.ts"
import { type LateCancel, LateCancels } from "../src/safety/LateCancels.ts"
import { MissedDates, type SaidMissed } from "../src/safety/MissedDates.ts"
import { copyFilesInMemory, TEST_COPY_KEYS } from "./copyFilesInMemory.ts"
import { TEST_BLUR } from "./testJpeg.ts"

const ania: Person = {
  id: UserId.make("eu_user_a0000000-0000-4000-8000-000000000001"),
  name: "Ania",
}
const marek: Person = {
  id: UserId.make("eu_user_a0000000-0000-4000-8000-000000000002"),
  name: "Marek",
}
const stranger = UserId.make("eu_user_a0000000-0000-4000-8000-000000000003")
const chat = {
  id: ChatId.make("eu_chat_0b0e7a52-6c1b-4a53-9d5c-0d2f5f0d1a01"),
  people: [ania, marek],
} as const

const say = (text: string, id: string = crypto.randomUUID()): ChatAction => ({
  _tag: "Send",
  id: MessageId.make(id),
  text,
})
const keep = (value: boolean): ChatAction => ({ _tag: "Keep", keep: value })

const TABLES = [
  ...["chat", "keeps", "messages", "photos", "clips", "reads", "arrivals", "goodbye"],
  ...["stop", "note", "told", "dates", "date_people", "date_badges", "blurs", "reviews"],
  ...["date_spots", "date_times", "date_instead", "date_arrivals", "date_missed", "quiet"],
  ...["no_dates", "date_late_cancels"],
  ...["date_reminders", "date_for_phones"],
  ...["ended", "to_copy", "score_notes"],
]

const folder = new URL("../migrations/", import.meta.url)
const migration = readdirSync(folder)
  .sort()
  .map((name) => readFileSync(new URL(name, folder), "utf8"))
  .join("\n")

const directoryLayer = ChatDirectory.layer.pipe(
  Layer.provide(
    Layer.effectDiscard(
      Effect.gen(function* () {
        const sql = yield* SqlClient.SqlClient
        for (const statement of migration.split(";").filter((part) => part.trim())) {
          yield* sql.unsafe(statement)
        }
      }),
    ),
  ),
  Layer.provideMerge(SqliteClient.layer({ filename: ":memory:" })),
)

/** A chat in memory. Its alarm runs on the test clock, so tests can skip hours. */
const startWith = Effect.fnUntraced(function* (chat: NewChat, withCopies = false) {
  const database = yield* Layer.build(directoryLayer)
  const directory = Context.get(database, ChatDirectory)
  /** How many rows a table of the big database has. */
  const count = (table: string) =>
    Effect.gen(function* () {
      const list = Context.get(database, SqlClient.SqlClient)
      return (yield* list`SELECT 1 FROM ${list(table)}`).length
    })
  const copied = copyFilesInMemory()
  const copies = Context.get(
    yield* Layer.build(
      ChatCopies.layer(withCopies ? yield* readCopyKeys(TEST_COPY_KEYS) : []).pipe(
        Layer.provide([
          Layer.succeed(CopyFiles, copied.service),
          Layer.succeed(SqlClient.SqlClient, Context.get(database, SqlClient.SqlClient)),
        ]),
      ),
    ),
    ChatCopies,
  )
  if (withCopies) {
    const list = Context.get(database, SqlClient.SqlClient)
    for (const { id } of chat.people) {
      yield* list`INSERT INTO consents (user_id, about, version, given_at)
        VALUES (${id}, 'matching', ${COPIES_SINCE_CONSENT}, 0)`
    }
  }
  const asks: Array<(message: CopiedMessage) => Effect.Effect<void>> = []
  /** What is in R2, by chat and message. */
  const files = new Map<string, Uint8Array>()
  const storage = yield* Layer.build(SqliteClient.layer({ filename: ":memory:" }))
  const sql = Context.get(storage, SqlClient.SqlClient)
  const events = yield* Ref.make<ReadonlyArray<ChatEvent>>([])
  /** What was sent to only one of the two. */
  const sentTo = yield* Ref.make<ReadonlyArray<readonly [UserId, ChatEvent]>>([])
  /** What the database knows about missed dates. */
  const missed = new Map<DateId, SaidMissed>()
  const lateCancels: Array<LateCancel> = []
  /** Who can't plan new dates, as the database says. */
  const noDates = yield* Ref.make<ChatStatus["noDates"]>([])
  /** What the chat said about how the two behaved. */
  const scoreNotes: Array<ScoreNote> = []
  const inboxes = new Map<UserId, ChatNews>()
  /** Inboxes that were told of something while the phones should stay quiet. */
  const quietly: Array<UserId> = []
  /** What phones were told about dates. */
  const phones: Array<readonly [UserId, DateNews["kind"], startsAt: number]> = []
  const inboxesDown = yield* Ref.make(false)
  const tellings = yield* Ref.make(0)
  const alarm = yield* Ref.make<Fiber.Fiber<void> | undefined>(undefined)
  const alarmsLate = yield* Ref.make(false)
  const listDown = yield* Ref.make(false)
  const filesDown = yield* Ref.make(false)
  const standing = yield* Ref.make<Standing>("open")
  const waitInAllChats = yield* Ref.make(0)
  const countingTakes = yield* Ref.make(0)
  /** Who picked badges for whom. */
  const picks = yield* Ref.make<ReadonlyArray<readonly [UserId, UserId, ReadonlyArray<Badge>]>>([])
  const scope = yield* Effect.scope

  const whenListUp = (update: Effect.Effect<void>) =>
    Effect.gen(function* () {
      if (yield* Ref.get(listDown)) return yield* Effect.die("chat list is down")
      yield* update
    })

  const host = ChatHost.of({
    setAlarm: (at) =>
      Effect.gen(function* () {
        const previous = yield* Ref.get(alarm)
        const next = yield* Effect.gen(function* () {
          const now = yield* Effect.clockWith((clock) => clock.currentTimeMillis)
          yield* Effect.sleep(at - now)
          // From here on this alarm has fired, so a new one must not stop it.
          yield* Ref.set(alarm, undefined)
          if (!(yield* Ref.get(alarmsLate))) yield* room.onAlarm
        }).pipe(Effect.forkIn(scope))
        yield* Ref.set(alarm, next)
        if (previous) yield* Fiber.interrupt(previous)
      }),
    broadcast: (event, only) =>
      only === undefined
        ? Ref.update(events, (all) => [...all, event])
        : Ref.update(sentTo, (all) => [...all, [only, event] as const]),
    disconnect: (only) =>
      only === undefined
        ? Ref.update(events, (all) => [...all, { _tag: "Ended" as const }])
        : Ref.update(sentTo, (all) => [...all, [only, { _tag: "Ended" }] as const]),
    wipe: Effect.gen(function* () {
      for (const table of TABLES) yield* sql.unsafe(`DROP TABLE ${table}`)
    }).pipe(Effect.orDie),
  })

  const room: ChatRoom["Service"] = Context.get(
    yield* Layer.build(
      ChatRoom.layer({ lifetime: CHAT_LIFETIME }).pipe(
        Layer.provide([
          Layer.succeed(ChatHost, host),
          Layer.succeed(ChatFiles, {
            put: (chat, id, bytes) => Effect.sync(() => void files.set(`${chat}/${id}`, bytes)),
            get: (chat, id, part) =>
              Effect.sync(() => {
                const file = files.get(`${chat}/${id}`) ?? null
                return part && file ? file.slice(part.at * part.size).slice(0, part.size) : file
              }),
            remove: (chat, id) => Effect.sync(() => void files.delete(`${chat}/${id}`)),
            removeAll: (chat, except) =>
              Effect.gen(function* () {
                if (yield* Ref.get(filesDown)) return yield* Effect.die("the files are down")
                const stay = new Set([...(except ?? [])].map((id) => `${chat}/${id}`))
                for (const key of files.keys()) {
                  if (key.startsWith(chat) && !stay.has(key)) files.delete(key)
                }
              }),
          }),
          Layer.succeed(AllChats, {
            countMessage: () =>
              Effect.gen(function* () {
                const time = yield* Ref.get(countingTakes)
                if (time > 0) yield* Effect.sleep(time)
                return yield* Ref.get(waitInAllChats)
              }),
          }),
          Layer.succeed(Inboxes, {
            tell: (userId, news, _, isQuiet) =>
              Effect.gen(function* () {
                if (yield* Ref.get(inboxesDown)) return yield* Effect.die("inboxes are down")
                yield* Ref.update(tellings, (count) => count + 1)
                inboxes.set(userId, news)
                if (isQuiet) quietly.push(userId)
              }),
            remove: (userId) => Effect.sync(() => void inboxes.delete(userId)),
          }),
          Layer.succeed(Phones, {
            tellOfDate: (userId, _, { kind, startsAt }) =>
              Effect.sync(() => void phones.push([userId, kind, startsAt])),
          }),
          Layer.succeed(SqlClient.SqlClient, sql),
          Layer.succeed(ChatCopies, copies),
          Layer.succeed(Scores, {
            agreed: (id) => id,
            note: (note) => Effect.sync(() => void scoreNotes.push(note)),
            all: Effect.succeed([]),
            cleanUp: Effect.undefined,
          }),
          Layer.succeed(Badges, {
            pick: (by, about, badges) =>
              Ref.update(picks, (all) => [...all, [by, about, badges] as const]),
            earnedBy: () => Effect.succeed(new Map()),
          }),
          Layer.succeed(LateCancels, {
            note: (cancel) =>
              Effect.gen(function* () {
                if (yield* Ref.get(listDown)) return yield* Effect.die("the database is down")
                lateCancels.push(cancel)
                return (yield* Ref.get(noDates)).length > 0
              }),
            cleanUp: Effect.void,
          }),
          Layer.effect(
            MissedDates,
            Effect.map(MissedDates, (real) => ({
              ...real,
              note: (said: SaidMissed) => Effect.sync(() => void missed.set(said.date, said)),
              takeBack: (date: DateId) => Effect.sync(() => void missed.delete(date)),
            })),
          ).pipe(
            Layer.provide(MissedDates.layer()),
            Layer.provide(Layer.succeed(SqlClient.SqlClient, sql)),
          ),
          Layer.succeed(ChatDirectory, {
            ...directory,
            keep: (id) => whenListUp(directory.keep(id)),
            remove: (id) => whenListUp(directory.remove(id)),
            askModerator: (id, message) =>
              whenListUp(
                Effect.andThen(
                  directory.askModerator(id, message),
                  Effect.forEach(asks, (ask) => ask(message), { discard: true }),
                ),
              ),
            noDatesFor: () => Ref.get(noDates),
            standingOf: () =>
              Effect.gen(function* () {
                if (yield* Ref.get(listDown)) return yield* Effect.die("chat list is down")
                return yield* Ref.get(standing)
              }),
          }),
        ]),
      ),
    ),
    ChatRoom,
  )
  yield* room.open(chat)

  const messagesFor = (userId: UserId) =>
    room
      .enter(userId)
      .pipe(
        Effect.map((event) =>
          event._tag === "Opened" ? event.messages.map((message) => message.text) : [],
        ),
      )
  const storedTables =
    sql`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`.pipe(
      Effect.map((rows) => rows.length),
    )
  /** Encrypting takes real time, which the test clock doesn't know. */
  const untilCopied = Effect.gen(function* () {
    for (let tries = 0; tries < 2000; tries++) {
      yield* Effect.promise(() => new Promise((done) => setImmediate(done)))
      if ((yield* storedTables) === 0) return
      const ended = yield* sql`SELECT 1 FROM ended`
      const left = yield* sql`SELECT 1 FROM to_copy LIMIT 1`
      if (
        withCopies &&
        ended.length > 0 &&
        left.length === 0 &&
        (yield* count("chat_copies")) > 0
      ) {
        // One of the two said goodbye, so the rest of the chat stays.
        if ((yield* sql`SELECT 1 FROM goodbye`).length > 0) return
      }
    }
    return yield* Effect.die("The chat was not copied")
  })
  return {
    untilCopied,
    room,
    copies,
    copied,
    database: Context.get(database, SqlClient.SqlClient),
    asks,
    count,
    directory,
    events,
    sentTo,
    inboxes,
    missed,
    scoreNotes,
    lateCancels,
    noDates,
    phones,
    quietly,
    inboxesDown,
    tellings,
    sql,
    alarmsLate,
    listDown,
    files,
    filesDown,
    standing,
    waitInAllChats,
    countingTakes,
    messagesFor,
    picks,
    storedTables,
  }
})
const startChat = startWith(chat)

describe("a chat", () => {
  it.effect("shows both people the same messages in order", () =>
    Effect.gen(function* () {
      const { room, events, messagesFor } = yield* startChat
      yield* room.handle(ania.id, say("Hi"))
      yield* room.handle(marek.id, say("Hello"))
      assert.deepStrictEqual(yield* messagesFor(ania.id), ["Hi", "Hello"])
      assert.deepStrictEqual(yield* messagesFor(marek.id), ["Hi", "Hello"])
      assert.deepStrictEqual(
        (yield* Ref.get(events)).map((event) => event._tag),
        ["MessageAdded", "MessageAdded"],
      )
    }).pipe(Effect.scoped),
  )

  it.effect("gives long chats in parts, from the newest to the oldest", () =>
    Effect.gen(function* () {
      const { room, sql } = yield* startChat
      for (let at = 1; at <= 2 * MESSAGES_AT_ONCE + 5; at++) {
        yield* sql`INSERT INTO messages (id, sender, nth, text, sent_at)
          VALUES (${crypto.randomUUID()}, ${ania.id}, ${at}, ${`${at}`}, 0)`
      }
      const opened = yield* room.enter(marek.id)
      if (opened._tag !== "Opened") return assert.fail("The chat is not open")
      const parts = [opened, yield* room.older(marek.id, opened.messages[0]?.seq ?? 0)]
      parts.push(yield* room.older(marek.id, parts[1]?.messages[0]?.seq ?? 0))
      assert.deepStrictEqual(
        parts.map(({ messages, hasOlder }) => [messages[0]?.text, messages.at(-1)?.text, hasOlder]),
        [
          ["56", "105", true],
          ["6", "55", true],
          ["1", "5", false],
        ],
      )
      const refused = yield* Effect.flip(room.older(stranger, 10))
      assert.strictEqual(refused._tag, "ChatNotFound")
    }).pipe(Effect.scoped),
  )

  it.effect("gives a copy for a report only to the two people in it", () =>
    Effect.gen(function* () {
      const { room } = yield* startChat
      yield* room.handle(ania.id, say("Hi"))
      yield* room.handle(marek.id, say("Hello"))
      const { messages: copy } = yield* room.copyFor(ania.id)
      assert.deepStrictEqual(
        copy.map(({ from, text }) => [from, text]),
        [
          [ania.id, "Hi"],
          [marek.id, "Hello"],
        ],
      )
      const nothing = { messages: [], dates: [] }
      assert.deepStrictEqual(yield* room.copyFor(stranger), nothing)
      yield* TestClock.adjust(CHAT_LIFETIME)
      assert.deepStrictEqual(yield* room.copyFor(ania.id), nothing)
    }).pipe(Effect.scoped),
  )

  it.effect("stores a message once when the phone sends it twice", () =>
    Effect.gen(function* () {
      const { room, events, messagesFor } = yield* startChat
      const message = say("Hi", "6f7a3c1e-58c8-4f0e-8a5b-2f6f0a3a7c11")
      yield* room.handle(ania.id, message)
      yield* room.handle(ania.id, message)
      assert.deepStrictEqual(yield* messagesFor(marek.id), ["Hi"])
      const [first, second] = yield* Ref.get(events)
      assert.deepStrictEqual(first, second)
    }).pipe(Effect.scoped),
  )

  it.effect("takes 20 messages a minute from each person", () =>
    Effect.gen(function* () {
      const { room, messagesFor } = yield* startChat
      const first = say("First")
      yield* room.handle(ania.id, first)
      yield* TestClock.adjust("40 seconds")
      for (let n = 2; n <= 20; n++) yield* room.handle(ania.id, say(`${n}`))

      const extra = say("One more")
      const refused = yield* Effect.flip(room.handle(ania.id, extra))
      assert.deepInclude(refused, { _tag: "TooManyMessages", retryAfter: 20_000 })
      // The other person has their own count, and a repeat is not a new message.
      yield* room.handle(marek.id, say("Hello"))
      yield* room.handle(ania.id, first)
      assert.strictEqual((yield* messagesFor(marek.id)).length, 21)

      yield* TestClock.adjust("20 seconds")
      yield* room.handle(ania.id, extra)
      assert.strictEqual((yield* messagesFor(marek.id)).at(-1), "One more")
      yield* Effect.flip(room.handle(ania.id, say("And another")))
    }).pipe(Effect.scoped),
  )

  it.effect("takes 1000 messages a day from each person", () =>
    Effect.gen(function* () {
      const { room } = yield* startChat
      yield* room.handle(ania.id, keep(true))
      yield* room.handle(marek.id, keep(true))
      for (let n = 1; n <= 1000; n++) {
        yield* room.handle(ania.id, say(`${n}`))
        yield* TestClock.adjust("3 seconds")
      }
      yield* TestClock.adjust("1 hour")
      const refused = yield* Effect.flip(room.handle(ania.id, say("One more")))
      const passed = Duration.toMillis("1 hour") + 1000 * 3000
      assert.deepInclude(refused, {
        _tag: "TooManyMessages",
        retryAfter: Duration.toMillis("24 hours") - passed,
      })
      yield* TestClock.adjust(Duration.toMillis("24 hours") - passed)
      yield* room.handle(ania.id, say("One more"))
    }).pipe(Effect.scoped),
  )

  it.effect("stores nothing when the person sent too much in all chats together", () =>
    Effect.gen(function* () {
      const { room, messagesFor, waitInAllChats } = yield* startChat
      const id = MessageId.make(crypto.randomUUID())
      const message = say("Hi", id)
      yield* Ref.set(waitInAllChats, 5000)
      const refused = yield* Effect.flip(room.handle(ania.id, message))
      assert.deepInclude(refused, { _tag: "TooManyMessages", id, retryAfter: 5000 })
      yield* Ref.set(waitInAllChats, 0)
      yield* room.handle(ania.id, message)
      assert.deepStrictEqual(yield* messagesFor(marek.id), ["Hi"])
    }).pipe(Effect.scoped),
  )

  it.effect("keeps the order in which things were sent, also when counting is slow", () =>
    Effect.gen(function* () {
      const { room, events, countingTakes } = yield* startChat
      yield* Ref.set(countingTakes, 1000)
      const sent = yield* Effect.all(
        [
          room.handle(ania.id, say("Shall we keep this?")),
          room.handle(ania.id, keep(true)),
          room.handle(marek.id, keep(true)),
        ],
        { concurrency: "unbounded" },
      ).pipe(Effect.forkChild)
      yield* TestClock.adjust(1000)
      yield* Fiber.join(sent)
      assert.deepStrictEqual(
        (yield* Ref.get(events)).map((event) => event._tag),
        ["MessageAdded", "StatusChanged", "StatusChanged"],
      )
    }).pipe(Effect.scoped),
  )

  it.effect("lets nobody else in", () =>
    Effect.gen(function* () {
      const { room, messagesFor } = yield* startChat
      assert.strictEqual((yield* Effect.flip(room.enter(stranger)))._tag, "ChatNotFound")
      yield* Effect.flip(room.handle(stranger, say("Hi")))
      yield* Effect.flip(room.handle(stranger, keep(true)))
      assert.deepStrictEqual(yield* messagesFor(ania.id), [])
    }).pipe(Effect.scoped),
  )
})

const clip = (kind: NewChatClip["kind"] = "voice", length = 3): NewChatClip => ({
  id: MessageId.make(crypto.randomUUID()),
  kind,
  state: "shown",
  seconds: 7,
  bars: kind === "voice" ? "0384" : "",
  bytes: Uint8Array.from({ length }, (_, at) => at % 251),
  blur: kind === "circle" ? TEST_BLUR : null,
})

const photo = (n = 1) => ({
  id: MessageId.make(crypto.randomUUID()),
  jpeg: Uint8Array.of(1, 2, n),
  width: 1200,
  height: 1600,
  state: "shown" as const,
  blur: TEST_BLUR,
})

describe("a photo or round video that a moderator has to look at", () => {
  const waiting: NewChatPhoto = { ...photo(), state: "checking" }
  const keyIn = (path = "") => new URL(path, "http://tact").searchParams.get("key") ?? ""

  /** Sends it, and finds the key that only the moderator gets. */
  const send = Effect.fnUntraced(function* (sent: NewChatPhoto | NewChatClip) {
    const all = yield* startChat
    const { room } = all
    const asked = yield* Ref.make<ReadonlyArray<CopiedMessage>>([])
    all.asks.push((message) => Ref.update(asked, (before) => [...before, message]))
    yield* "jpeg" in sent ? room.addPhoto(ania.id, sent) : room.addClip(ania.id, sent)
    const [message] = yield* Ref.get(asked)
    const event = yield* room.enter(marek.id)
    const own = event._tag === "Opened" ? event.messages.at(-1) : undefined
    return {
      ...all,
      asked,
      key: keyIn((message?.photo ?? message?.clip)?.path),
      sharedKey: keyIn((own?.photo ?? own?.clip)?.path),
    }
  })

  it.effect("is asked about once, and only the moderator can open it", () =>
    Effect.gen(function* () {
      const { room, asked, key, sharedKey } = yield* send(waiting)
      yield* room.handle(marek.id, say("What is it?"))
      assert.lengthOf(yield* Ref.get(asked), 1)
      assert.notStrictEqual(key, sharedKey)
      assert.isNull(yield* room.openPhoto(waiting.id, sharedKey))
      assert.deepStrictEqual(yield* room.openPhoto(waiting.id, key), waiting.jpeg)

      yield* room.decideFile(waiting.id, "blurred")
      assert.deepStrictEqual(yield* room.openPhoto(waiting.id, sharedKey), waiting.jpeg)
      assert.isNull(yield* room.openPhoto(waiting.id, key))
    }).pipe(Effect.scoped),
  )

  it.effect("is deleted when it is refused, and both see that it was", () =>
    Effect.gen(function* () {
      const film: NewChatClip = {
        id: MessageId.make(crypto.randomUUID()),
        kind: "circle",
        state: "checking",
        seconds: 7,
        bars: "",
        blur: TEST_BLUR,
        bytes: new Uint8Array(CLIP_PART + 5),
      }
      const { room, events, files, key, sharedKey, sql } = yield* send(film)
      assert.isNotNull(yield* room.findClip(film.id, key))
      yield* room.decideFile(film.id, "refused")
      const last = (yield* Ref.get(events)).at(-1)
      assert.strictEqual(last?._tag === "MessageAdded" && last.message.clip?.state, "refused")
      for (const each of [key, sharedKey]) assert.isNull(yield* room.findClip(film.id, each))
      assert.strictEqual(files.size, 0)
      for (const table of ["blurs", "reviews"]) {
        assert.lengthOf(yield* sql`SELECT 1 FROM ${sql(table)}`, 0)
      }
      // Decided is decided.
      yield* room.decideFile(film.id, "shown")
      assert.isNull(yield* room.findClip(film.id, sharedKey))
    }).pipe(Effect.scoped),
  )

  it.effect(
    "is asked about again when the list was out of reach, and forgotten with the chat",
    () =>
      Effect.gen(function* () {
        const { room, count, listDown } = yield* startChat
        yield* Ref.set(listDown, true)
        yield* room.addPhoto(ania.id, waiting)
        assert.strictEqual(yield* count("chat_files"), 0)
        yield* Ref.set(listDown, false)
        yield* TestClock.adjust("5 minutes")
        assert.strictEqual(yield* count("chat_files"), 1)
        yield* room.handle(ania.id, { _tag: "Goodbye", line: "noMatch" })
        assert.strictEqual(yield* count("chat_files"), 0)
      }).pipe(Effect.scoped),
  )
})

describe("a photo in a chat", () => {
  /** What the address of the last photo leads to. */
  const openLast = Effect.fnUntraced(function* (room: ChatRoom["Service"]) {
    const event = yield* room.enter(marek.id)
    const path = event._tag === "Opened" ? event.messages.at(-1)?.photo?.path : undefined
    const url = new URL(path ?? "", "http://tact")
    const id = MessageId.make(url.pathname.split("/").at(-1) ?? "")
    const key = url.searchParams.get("key") ?? ""
    return { id, key, open: room.openPhoto(id, key) }
  })

  it.effect("is a message that both can load", () =>
    Effect.gen(function* () {
      const { room, events, inboxes, sql } = yield* startChat
      const sent = photo()
      yield* room.handle(ania.id, say("Look"))
      yield* room.addPhoto(ania.id, sent)
      yield* room.addPhoto(ania.id, sent)
      const [, first, again] = yield* Ref.get(events)
      assert.deepStrictEqual(first, again)
      const shown = first?._tag === "MessageAdded" ? first.message.photo : null
      assert.strictEqual(shown?.blur, TEST_BLUR)
      assert.deepInclude(inboxes.get(marek.id), { unread: 2, yourTurn: true })
      const { id, key, open } = yield* openLast(room)
      assert.strictEqual(id, sent.id)
      assert.deepStrictEqual(yield* open, sent.jpeg)
      assert.isNull(yield* room.openPhoto(id, "guess"))
      assert.isNull(yield* room.openPhoto(photo().id, key))
      // Nothing is shown before the check has seen it.
      yield* sql`UPDATE photos SET state = 'checking'`
      assert.isNull(yield* open)
    }).pipe(Effect.scoped),
  )

  it.effect("is deleted before the chat forgets it, and later when that fails", () =>
    Effect.gen(function* () {
      const { room, files, filesDown, storedTables } = yield* startChat
      yield* room.addPhoto(ania.id, photo())
      yield* Ref.set(filesDown, true)
      yield* Effect.exit(room.end)
      assert.strictEqual(files.size, 1)
      assert.isAbove(yield* storedTables, 0)
      yield* Ref.set(filesDown, false)
      yield* TestClock.adjust("1 hour")
      assert.strictEqual(files.size, 0)
      assert.strictEqual(yield* storedTables, 0)
    }).pipe(Effect.scoped),
  )

  it.effect("is gone after a goodbye, and when the chat ends", () =>
    Effect.gen(function* () {
      const left = yield* startChat
      yield* left.room.addPhoto(ania.id, photo())
      const gone = yield* openLast(left.room)
      yield* left.room.handle(ania.id, { _tag: "Goodbye", line: "noMatch" })
      assert.isNull(yield* gone.open)
      assert.strictEqual((yield* left.sql`SELECT 1 FROM photos`).length, 0)
      assert.strictEqual(left.files.size, 0)
      assert.strictEqual((yield* left.sql`SELECT 1 FROM blurs`).length, 0)
      const refused = yield* Effect.flip(left.room.addPhoto(marek.id, photo()))
      assert.strictEqual(refused._tag, "ChatNotFound")

      const ended = yield* startChat
      yield* ended.room.addPhoto(ania.id, photo())
      const last = yield* openLast(ended.room)
      yield* TestClock.adjust(CHAT_LIFETIME)
      assert.isNull(yield* last.open)
      assert.strictEqual(yield* ended.storedTables, 0)
    }).pipe(Effect.scoped),
  )

  it.effect("is gone after a block, and neither of the two can send another", () =>
    Effect.gen(function* () {
      const { room, standing, storedTables } = yield* startChat
      yield* room.addPhoto(ania.id, photo())
      const last = yield* openLast(room)
      const [kept] = (yield* room.copyFor(marek.id)).messages
      assert.deepInclude(kept?.photo, { state: "shown" })
      yield* Ref.set(standing, "gone")
      yield* room.lookAgain
      assert.isNull(yield* last.open)
      assert.strictEqual(yield* storedTables, 0)
      for (const { id } of [ania, marek]) {
        const refused = yield* Effect.flip(room.addPhoto(id, photo()))
        assert.strictEqual(refused._tag, "ChatNotFound")
      }
    }).pipe(Effect.scoped),
  )

  it.effect("is refused from strangers, in a paused chat, and after too many in a day", () =>
    Effect.gen(function* () {
      const { room, standing } = yield* startChat
      const tryIt = (who: UserId, one = photo()) =>
        room.addPhoto(who, one).pipe(
          Effect.as("sent"),
          Effect.catch((error) => Effect.succeed(error._tag)),
        )
      assert.strictEqual(yield* tryIt(stranger), "ChatNotFound")
      yield* Ref.set(standing, "paused")
      yield* room.lookAgain
      assert.strictEqual(yield* tryIt(ania.id), "ChatPaused")
      yield* Ref.set(standing, "open")
      yield* room.lookAgain
      const first = photo()
      assert.strictEqual(yield* tryIt(ania.id, first), "sent")
      for (let n = 2; n <= CHAT_PHOTOS_A_DAY; n++) {
        yield* TestClock.adjust("10 seconds")
        assert.strictEqual(yield* tryIt(ania.id), "sent")
      }
      assert.strictEqual(yield* tryIt(ania.id), "TooManyFiles")
      assert.strictEqual(yield* tryIt(ania.id, first), "sent")
      assert.strictEqual(yield* tryIt(marek.id), "sent")
    }).pipe(Effect.scoped),
  )
})

describe("a voice message or a round video", () => {
  const keyIn = (message: Message | undefined) =>
    new URL(message?.clip?.path ?? "", "http://tact").searchParams.get("key") ?? ""
  const last = Effect.fnUntraced(function* (room: ChatRoom["Service"]) {
    const event = yield* room.enter(marek.id)
    const message = event._tag === "Opened" ? event.messages.at(-1) : undefined
    return { message, key: keyIn(message) }
  })

  it.effect("is a message whose file is read in parts", () =>
    Effect.gen(function* () {
      const { room, inboxes, sql } = yield* startChat
      const sent = clip("circle", CLIP_PART * 2 + 5)
      yield* room.addClip(ania.id, sent)
      yield* room.addClip(ania.id, sent)
      const { message, key } = yield* last(room)
      assert.deepInclude(message?.clip, { kind: "circle", seconds: 7, words: null })
      assert.deepInclude(inboxes.get(marek.id), { unread: 1, yourTurn: true })
      assert.deepStrictEqual(yield* room.findClip(sent.id, key), {
        length: sent.bytes.length,
        kind: "circle",
      })
      const parts = [0, 1, 2].map((part) => room.clipPart(sent.id, key, part))
      const [a, b, c] = yield* Effect.all(parts)
      const stored = Buffer.concat([a, b, c].map((part) => part ?? new Uint8Array()))
      assert.isTrue(stored.equals(sent.bytes))

      assert.isNull(yield* room.findClip(sent.id, "guess"))
      assert.isNull(yield* room.clipPart(sent.id, "guess", 0))
      yield* sql`UPDATE clips SET state = 'checking'`
      assert.isNull(yield* room.findClip(sent.id, key))
      assert.isNull(yield* room.clipPart(sent.id, key, 0))
    }).pipe(Effect.scoped),
  )

  it.effect("gets its words later, once, and only from who said them", () =>
    Effect.gen(function* () {
      const { room, events } = yield* startChat
      const sent = clip()
      yield* room.addClip(ania.id, sent)
      const words = (words: string) => ({ _tag: "Words", id: sent.id, words }) as const
      yield* room.handle(marek.id, words("I said this"))
      assert.isNull((yield* last(room)).message?.clip?.words)
      yield* room.handle(ania.id, words("See you there"))
      yield* room.handle(ania.id, words("Or not"))
      const { message } = yield* last(room)
      if (message === undefined) return assert.fail("The message is gone")
      assert.deepInclude(message.clip, { words: "See you there", bars: "0384" })
      assert.deepStrictEqual((yield* Ref.get(events)).at(-1), { _tag: "MessageAdded", message })
      assert.strictEqual((yield* Ref.get(events)).length, 2)
    }).pipe(Effect.scoped),
  )

  it.effect("gets a missing blur later, once, and only from who sent it", () =>
    Effect.gen(function* () {
      const { room, events } = yield* startChat
      const sent = { ...clip("circle"), blur: null }
      yield* room.addClip(ania.id, sent)
      const command = { _tag: "Blur", id: sent.id, blur: TEST_BLUR } as const
      yield* room.handle(marek.id, command)
      assert.isNull((yield* last(room)).message?.clip?.blur)
      yield* room.handle(ania.id, command)
      yield* room.handle(ania.id, command)
      const { message } = yield* last(room)
      assert.strictEqual(message?.clip?.blur, TEST_BLUR)
      assert.strictEqual((yield* Ref.get(events)).length, 2)

      const voice = clip()
      yield* room.addClip(ania.id, voice)
      yield* room.handle(ania.id, { ...command, id: voice.id })
      assert.isNull((yield* last(room)).message?.clip?.blur)
    }).pipe(Effect.scoped),
  )

  it.effect("has no words when it is a round video", () =>
    Effect.gen(function* () {
      const { room } = yield* startChat
      const sent = clip("circle")
      yield* room.addClip(ania.id, sent)
      yield* room.handle(ania.id, { _tag: "Words", id: sent.id, words: "See you there" })
      const { message } = yield* last(room)
      assert.deepInclude(message?.clip, { kind: "circle", words: null })
    }).pipe(Effect.scoped),
  )

  it.effect("is gone after a goodbye, and has a limit for each kind", () =>
    Effect.gen(function* () {
      const { room, sql, files } = yield* startChat
      for (let n = 1; n <= CLIPS_A_DAY.circle; n++) {
        yield* room.addClip(ania.id, clip("circle"))
        yield* TestClock.adjust("10 seconds")
      }
      const refused = yield* Effect.flip(room.addClip(ania.id, clip("circle")))
      assert.strictEqual(refused._tag, "TooManyFiles")
      const voice = clip()
      yield* room.addClip(ania.id, voice)
      const { key } = yield* last(room)
      yield* room.handle(marek.id, { _tag: "Goodbye", line: "noMatch" })
      assert.isNull(yield* room.findClip(voice.id, key))
      assert.strictEqual(files.size, 0)
      assert.strictEqual((yield* sql`SELECT 1 FROM clips`).length, 0)
    }).pipe(Effect.scoped),
  )

  it.effect("is gone after a block, and a report gets what was said", () =>
    Effect.gen(function* () {
      const { room, standing, storedTables } = yield* startChat
      const sent = [clip(), clip("circle")]
      for (const each of sent) yield* room.addClip(ania.id, each)
      const { messages: kept } = yield* room.copyFor(marek.id)
      assert.deepStrictEqual(
        kept.map((message) => message.clip?.kind),
        ["voice", "circle"],
      )
      const keys = kept.map((message) => keyIn(message))
      yield* Ref.set(standing, "gone")
      yield* room.lookAgain
      assert.strictEqual(yield* storedTables, 0)
      for (const [at, each] of sent.entries()) {
        assert.isNull(yield* room.findClip(each.id, keys[at] ?? ""))
        const refused = yield* Effect.flip(room.addClip(marek.id, each))
        assert.strictEqual(refused._tag, "ChatNotFound")
      }
    }).pipe(Effect.scoped),
  )
})

describe("after 24 hours", () => {
  it.effect("the chat deletes itself for both people", () =>
    Effect.gen(function* () {
      const { room, directory, events, messagesFor, storedTables } = yield* startChat
      yield* room.handle(ania.id, say("Hi"))

      yield* TestClock.adjust(Duration.subtract(CHAT_LIFETIME, Duration.minutes(1)))
      assert.deepStrictEqual(yield* messagesFor(marek.id), ["Hi"])
      assert.strictEqual((yield* directory.listFor(ania.id)).length, 1)

      yield* TestClock.adjust("1 minute")
      yield* Effect.flip(room.enter(ania.id))
      yield* Effect.flip(room.enter(marek.id))
      assert.deepStrictEqual((yield* Ref.get(events)).at(-1), { _tag: "Ended" })
      assert.deepStrictEqual(yield* directory.listFor(ania.id), [])
      assert.deepStrictEqual(yield* directory.listFor(marek.id), [])
      assert.strictEqual(yield* storedTables, 0)
    }).pipe(Effect.scoped),
  )

  it.effect("the chat still ends when only one person wants to keep it", () =>
    Effect.gen(function* () {
      const { room } = yield* startChat
      yield* room.handle(ania.id, keep(true))
      yield* TestClock.adjust("24 hours")
      yield* Effect.flip(room.enter(ania.id))
    }).pipe(Effect.scoped),
  )

  it.effect("the chat still ends when someone changed their mind before the other agreed", () =>
    Effect.gen(function* () {
      const { room } = yield* startChat
      yield* room.handle(ania.id, keep(true))
      yield* room.handle(ania.id, keep(false))
      yield* room.handle(marek.id, keep(true))
      yield* TestClock.adjust("24 hours")
      yield* Effect.flip(room.enter(ania.id))
    }).pipe(Effect.scoped),
  )

  it.effect("the chat stays when both agreed, and one person can't undo that", () =>
    Effect.gen(function* () {
      const { room, directory, events, messagesFor } = yield* startChat
      yield* room.handle(ania.id, say("Hi"))
      yield* room.handle(ania.id, keep(true))
      yield* room.handle(marek.id, keep(true))
      assert.deepStrictEqual((yield* Ref.get(events)).at(-1), {
        _tag: "StatusChanged",
        status: {
          endsAt: null,
          keptBy: [ania.id, marek.id],
          paused: false,
          datesGoOn: false,
          waitsFor: null,
          date: null,
          noDates: [],
        },
      })
      yield* room.handle(ania.id, keep(false))

      yield* TestClock.adjust("365 days")
      assert.deepStrictEqual(yield* messagesFor(marek.id), ["Hi"])
      assert.strictEqual((yield* directory.listFor(ania.id))[0]?.endsAt, null)
    }).pipe(Effect.scoped),
  )

  it.effect("nobody can read, write or keep the chat while its alarm is late", () =>
    Effect.gen(function* () {
      const { room, directory, alarmsLate } = yield* startChat
      yield* Ref.set(alarmsLate, true)
      yield* room.handle(ania.id, keep(true))
      yield* TestClock.adjust("24 hours")
      yield* Effect.flip(room.enter(ania.id))
      yield* Effect.flip(room.handle(ania.id, say("Hi")))
      yield* Effect.flip(room.handle(marek.id, keep(true)))
      assert.deepStrictEqual(yield* directory.listFor(ania.id), [])
    }).pipe(Effect.scoped),
  )
})

describe("when one of the two can't chat", () => {
  it.effect("time stands still for a face check, and the chat gets back what was left", () =>
    Effect.gen(function* () {
      const { room, directory, inboxes, standing, messagesFor } = yield* startChat
      yield* room.handle(ania.id, say("Hi"))
      yield* TestClock.adjust("20 hours")
      yield* Ref.set(standing, "stopped")
      yield* room.lookAgain
      const before = inboxes.get(marek.id)
      yield* TestClock.adjust("10 days")
      yield* room.lookAgain
      assert.deepStrictEqual(yield* messagesFor(marek.id), ["Hi"])
      assert.deepStrictEqual(inboxes.get(marek.id), before)
      assert.lengthOf(yield* directory.listFor(marek.id), 1)
      yield* Ref.set(standing, "open")
      yield* room.lookAgain
      const endsAt = Duration.toMillis(Duration.days(10)) + Duration.toMillis(CHAT_LIFETIME)
      assert.strictEqual((yield* directory.listFor(marek.id))[0]?.endsAt, endsAt)
      assert.strictEqual(inboxes.get(marek.id)?.endsAt, endsAt)
      yield* TestClock.adjust("3 hours")
      assert.deepStrictEqual(yield* messagesFor(marek.id), ["Hi"])
      yield* TestClock.adjust("1 hour")
      assert.strictEqual((yield* Effect.flip(room.enter(marek.id)))._tag, "ChatNotFound")
      assert.deepStrictEqual(yield* directory.listFor(marek.id), [])
    }).pipe(Effect.scoped),
  )

  it.effect("a face check that nobody passes ends the chat, and a kept chat stays", () =>
    Effect.gen(function* () {
      for (const kept of [true, false]) {
        const { room, standing } = yield* startChat
        for (const { id } of kept ? [ania, marek] : []) yield* room.handle(id, keep(true))
        yield* Ref.set(standing, "stopped")
        yield* room.lookAgain
        yield* TestClock.adjust(STOPPED_AT_MOST)
        if (kept) assert.deepInclude(yield* room.enter(marek.id), { _tag: "Opened" })
        else assert.strictEqual((yield* Effect.flip(room.enter(marek.id)))._tag, "ChatNotFound")
      }
    }).pipe(Effect.scoped),
  )

  it.effect("after missed dates, time stands still, dates go on, and it ends by itself", () =>
    Effect.gen(function* () {
      const { room, id, standing, dateFor, directory, inboxes, messagesFor } = yield* agreeOnDate
      yield* TestClock.adjust("42 hours")
      const quietUntil = 66 * HOUR
      yield* Ref.set(standing, { quietUntil })
      yield* room.lookAgain
      assert.deepInclude(inboxes.get(ania.id), {
        silence: "paused",
        date: { startsAt: plan.startsAt, asks: "stillOn" },
      })
      yield* room.handle(ania.id, say("Hi"))
      yield* room.handle(ania.id, askOut())
      assert.deepStrictEqual(yield* messagesFor(marek.id), [])
      yield* room.handle(ania.id, { _tag: "ConfirmDate", id })
      assert.deepInclude(yield* dateFor(marek.id), { id, coming: [ania.id] })
      yield* room.handle(marek.id, { _tag: "CancelDate", id })
      assert.deepInclude(yield* dateFor(ania.id), { state: "cancelled" })

      yield* Ref.set(standing, "open")
      yield* TestClock.adjust("23 hours")
      assert.deepInclude(inboxes.get(ania.id), { silence: "paused" })
      yield* TestClock.adjust("1 hour")
      // The day that they get after cancelling begins only now.
      assert.deepInclude(inboxes.get(ania.id), { silence: null, endsAt: quietUntil + 24 * HOUR })
      assert.strictEqual((yield* directory.listFor(ania.id))[0]?.endsAt, quietUntil + 24 * HOUR)
    }).pipe(Effect.scoped),
  )

  it.effect("a chat that both keep after a date gets no end back", () =>
    Effect.gen(function* () {
      const { room, id, standing, directory } = yield* agreeOnDate
      yield* TestClock.adjust("51 hours")
      yield* Ref.set(standing, { quietUntil: 60 * HOUR })
      yield* room.lookAgain
      for (const who of [ania, marek]) {
        yield* room.handle(who.id, { _tag: "SayHowItWent", id, outcome: "liked" })
      }
      yield* Ref.set(standing, "open")
      yield* TestClock.adjust("60 days")
      assert.deepInclude(yield* room.enter(ania.id), { _tag: "Opened" })
      assert.strictEqual((yield* directory.listFor(ania.id))[0]?.endsAt, null)
    }).pipe(Effect.scoped),
  )

  it.effect("nobody can write or keep it, the time goes on, and it can go on again", () =>
    Effect.gen(function* () {
      const { inboxes, room, events, standing, messagesFor } = yield* startChat
      yield* room.handle(ania.id, say("Hi"))
      yield* Ref.set(standing, "paused")
      yield* room.lookAgain
      yield* room.lookAgain
      const endsAt = Duration.toMillis(CHAT_LIFETIME)
      const paused = {
        endsAt,
        keptBy: [],
        paused: true,
        datesGoOn: false,
        waitsFor: null,
        date: null,
        noDates: [],
      }
      assert.deepStrictEqual((yield* Ref.get(events)).slice(1), [
        { _tag: "StatusChanged", status: paused },
      ])
      const waiting = say("Are you there?")
      yield* room.handle(marek.id, waiting)
      yield* room.handle(marek.id, keep(true))
      assert.deepInclude(yield* room.enter(marek.id), { status: paused })
      assert.deepInclude(inboxes.get(marek.id), { silence: "paused" })
      assert.deepStrictEqual(yield* messagesFor(marek.id), ["Hi"])

      yield* Ref.set(standing, "open")
      yield* room.lookAgain
      yield* room.handle(marek.id, waiting)
      assert.deepStrictEqual(yield* messagesFor(marek.id), ["Hi", "Are you there?"])

      yield* Ref.set(standing, "paused")
      yield* room.lookAgain
      yield* TestClock.adjust("24 hours")
      yield* Effect.flip(room.enter(marek.id))
    }).pipe(Effect.scoped),
  )

  it.effect("opening the chat notices a change that nobody told it about", () =>
    Effect.gen(function* () {
      const { room, standing, listDown } = yield* startChat
      yield* Ref.set(standing, "paused")
      assert.nestedPropertyVal(yield* room.enter(marek.id), "status.paused", true)
      yield* Ref.set(standing, "open")
      yield* Ref.set(listDown, true)
      assert.nestedPropertyVal(yield* room.enter(marek.id), "status.paused", true)
      yield* Ref.set(listDown, false)
      assert.nestedPropertyVal(yield* room.enter(marek.id), "status.paused", false)
    }).pipe(Effect.scoped),
  )

  it.effect("a deleted account ends the chat for both, also a kept one", () =>
    Effect.gen(function* () {
      const { room, directory, events, standing, storedTables } = yield* startChat
      yield* room.handle(ania.id, say("Hi"))
      yield* room.handle(ania.id, keep(true))
      yield* room.handle(marek.id, keep(true))
      yield* Ref.set(standing, "gone")
      yield* room.lookAgain
      assert.deepStrictEqual((yield* Ref.get(events)).at(-1), { _tag: "Ended" })
      assert.deepStrictEqual(yield* directory.listFor(marek.id), [])
      assert.strictEqual(yield* storedTables, 0)
      yield* Effect.flip(room.enter(marek.id))
      // Neither being told twice nor the leftover alarm does any harm.
      yield* room.lookAgain
      yield* TestClock.adjust("1 hour")
      assert.strictEqual(yield* storedTables, 0)
    }).pipe(Effect.scoped),
  )
})

describe("when the chat list can't be reached", () => {
  it.effect("deleting is tried again until it works", () =>
    Effect.gen(function* () {
      const { listDown, storedTables } = yield* startChat
      yield* Ref.set(listDown, true)
      yield* TestClock.adjust("25 hours")
      assert.isAbove(yield* storedTables, 0)
      yield* Ref.set(listDown, false)
      yield* TestClock.adjust("1 minute")
      assert.strictEqual(yield* storedTables, 0)
    }).pipe(Effect.scoped),
  )

  it.effect("a kept chat comes back to the list", () =>
    Effect.gen(function* () {
      const { room, directory, listDown } = yield* startChat
      yield* Ref.set(listDown, true)
      yield* room.handle(ania.id, keep(true))
      yield* room.handle(marek.id, keep(true))
      yield* TestClock.adjust("24 hours")
      yield* Ref.set(listDown, false)
      yield* TestClock.adjust("1 minute")
      assert.strictEqual((yield* directory.listFor(ania.id))[0]?.endsAt, null)
      yield* room.enter(ania.id)
    }).pipe(Effect.scoped),
  )
})

const read = (seq: number): ChatAction => ({ _tag: "Read", seq })

describe("receipts", () => {
  it.effect("tell only the writer what has arrived and what was read", () =>
    Effect.gen(function* () {
      const { room, sentTo, events, inboxes } = yield* startChat
      const told = Ref.get(sentTo)
      yield* room.handle(marek.id, say("Hi"))
      yield* room.handle(marek.id, say("Are you there?"))
      assert.strictEqual(inboxes.get(ania.id)?.newest, 2)
      assert.strictEqual(inboxes.get(marek.id)?.newest, 0)
      yield* room.arrived(ania.id, 2)
      yield* room.arrived(ania.id, 1)
      const arrived = { _tag: "ReceiptsChanged", receipts: { arrived: 2, read: 0 } } as const
      assert.deepStrictEqual(yield* told, [[marek.id, arrived]])

      yield* room.handle(ania.id, read(1))
      yield* room.handle(ania.id, read(2))
      yield* room.handle(ania.id, read(2))
      assert.deepStrictEqual(
        (yield* told).slice(1).map(([, event]) => "receipts" in event && event.receipts),
        [
          { arrived: 2, read: 1 },
          { arrived: 2, read: 2 },
        ],
      )
      assert.isFalse((yield* Ref.get(events)).some(({ _tag }) => _tag === "ReceiptsChanged"))
      assert.deepInclude(yield* room.enter(marek.id), { receipts: { arrived: 2, read: 2 } })
      assert.deepInclude(yield* room.enter(ania.id), { receipts: { arrived: 0, read: 0 } })
    }).pipe(Effect.scoped),
  )

  it.effect("are only about what is written already, and only from the two", () =>
    Effect.gen(function* () {
      const { room, sentTo } = yield* startChat
      yield* room.handle(ania.id, say("Hello"))
      yield* room.arrived(stranger, 1)
      yield* room.arrived(ania.id, 1)
      yield* room.handle(ania.id, read(1))
      yield* room.handle(marek.id, read(99))
      yield* room.handle(ania.id, say("And this one?"))
      const receipts = { arrived: 1, read: 1 }
      assert.deepStrictEqual(yield* Ref.get(sentTo), [
        [ania.id, { _tag: "ReceiptsChanged", receipts }],
      ])
      assert.deepInclude(yield* room.enter(ania.id), { receipts })

      yield* TestClock.adjust("25 hours")
      yield* room.arrived(marek.id, 2)
      assert.strictEqual((yield* Ref.get(sentTo)).length, 1)
    }).pipe(Effect.scoped),
  )
})

describe("an inbox", () => {
  it.effect("knows what is new, whose turn it is, and what was seen", () =>
    Effect.gen(function* () {
      const { room, inboxes, tellings } = yield* startChat
      assert.deepInclude(inboxes.get(ania.id), { unread: 0, isNew: true, yourTurn: false })
      yield* room.handle(ania.id, read(0))
      assert.deepInclude(inboxes.get(ania.id), { isNew: false })
      assert.deepInclude(inboxes.get(marek.id), { isNew: true })

      yield* TestClock.adjust("1 minute")
      yield* room.handle(marek.id, say("Hi"))
      yield* room.handle(marek.id, say("Are you there?"))
      assert.deepInclude(inboxes.get(ania.id), { unread: 2, yourTurn: true, changedAt: 60_000 })
      assert.deepInclude(inboxes.get(marek.id), { unread: 0, yourTurn: false })

      yield* room.handle(ania.id, read(1))
      assert.deepInclude(inboxes.get(ania.id), { unread: 1 })
      yield* room.handle(ania.id, read(2))
      assert.deepInclude(inboxes.get(ania.id), { unread: 0, yourTurn: true })
      const before = yield* Ref.get(tellings)
      yield* room.handle(ania.id, read(1))
      yield* room.handle(ania.id, read(2))
      assert.strictEqual(yield* Ref.get(tellings), before)

      yield* room.handle(ania.id, say("Hello"))
      assert.deepInclude(inboxes.get(ania.id), { yourTurn: false })
      assert.deepInclude(inboxes.get(marek.id), { unread: 1, yourTurn: true })
      yield* TestClock.adjust("24 hours")
      assert.strictEqual(inboxes.size, 0)
    }).pipe(Effect.scoped),
  )

  it.effect("hears later what it missed, and the chat still ends on time", () =>
    Effect.gen(function* () {
      const { room, inboxes, inboxesDown, storedTables } = yield* startChat
      yield* Ref.set(inboxesDown, true)
      yield* room.handle(ania.id, say("Hi"))
      assert.deepInclude(inboxes.get(marek.id), { unread: 0 })
      yield* TestClock.adjust("5 minutes")
      yield* Ref.set(inboxesDown, false)
      yield* TestClock.adjust("1 minute")
      assert.deepInclude(inboxes.get(marek.id), { unread: 1 })
      yield* TestClock.adjust("24 hours")
      assert.strictEqual(yield* storedTables, 0)
    }).pipe(Effect.scoped),
  )

  it.effect("works for chats from before there were inboxes", () =>
    Effect.gen(function* () {
      const { sql, directory } = yield* startChat
      const first = ["chat", "keeps", "messages"]
      for (const table of TABLES.filter((name) => !first.includes(name)))
        yield* sql.unsafe(`DROP TABLE ${table}`)
      const inboxes = new Map<UserId, ChatNews>()
      const nothing = () => Effect.void
      const services = yield* Layer.build(
        ChatRoom.layer({ lifetime: CHAT_LIFETIME }).pipe(
          Layer.provide([
            Layer.succeed(ChatHost, {
              setAlarm: nothing,
              broadcast: nothing,
              disconnect: nothing,
              wipe: Effect.void,
            }),
            Layer.succeed(AllChats, { countMessage: () => Effect.succeed(0) }),
            Layer.succeed(ChatFiles, {
              put: nothing,
              get: () => Effect.succeed(null),
              remove: nothing,
              removeAll: nothing,
            }),
            Layer.succeed(Phones, { tellOfDate: () => Effect.void }),
            Layer.succeed(Inboxes, {
              tell: (userId, news) => Effect.sync(() => void inboxes.set(userId, news)),
              remove: nothing,
            }),
            Layer.succeed(ChatDirectory, directory),
            Layer.succeed(Badges, { pick: nothing, earnedBy: () => Effect.succeed(new Map()) }),
            Layer.succeed(SqlClient.SqlClient, sql),
            Scores.layer.pipe(Layer.provide(Layer.succeed(SqlClient.SqlClient, sql))),
            MissedDates.layer().pipe(Layer.provide(Layer.succeed(SqlClient.SqlClient, sql))),
            LateCancels.layer.pipe(Layer.provide(Layer.succeed(SqlClient.SqlClient, sql))),
            ChatCopies.layer([]).pipe(
              Layer.provide([
                Layer.succeed(CopyFiles, copyFilesInMemory().service),
                Layer.succeed(SqlClient.SqlClient, sql),
              ]),
            ),
          ]),
        ),
      )
      const room = Context.get(services, ChatRoom)
      yield* room.handle(ania.id, say("Hi"))
      assert.deepInclude(inboxes.get(marek.id), { unread: 1 })
    }).pipe(Effect.scoped),
  )
})

describe("a demo chat", () => {
  it.effect("can be shorter, and ends at once without a goodbye", () =>
    Effect.gen(function* () {
      const { room, directory, events, inboxes, storedTables } = yield* startChat
      yield* room.handle(ania.id, say("Hi"))
      yield* room.end
      assert.deepStrictEqual((yield* Ref.get(events)).at(-1), { _tag: "Ended" })
      assert.strictEqual(yield* storedTables, 0)
      assert.lengthOf(yield* directory.listFor(marek.id), 0)
      assert.strictEqual(inboxes.size, 0)
      // Nothing is left to end.
      yield* room.end
      assert.strictEqual(yield* storedTables, 0)

      const lifetime = Duration.toMillis("2 hours")
      const { endsAt } = yield* room.open({ ...chat, lifetime })
      const now = yield* Effect.clockWith((clock) => clock.currentTimeMillis)
      assert.strictEqual(endsAt, now + lifetime)
      yield* TestClock.adjust("2 hours")
      assert.strictEqual(yield* storedTables, 0)
    }).pipe(Effect.scoped),
  )
})

describe("a goodbye", () => {
  const goodbye: ChatAction = { _tag: "Goodbye", line: "metSomeone" }
  const said = { _tag: "SaidGoodbye", peer: ania, line: "metSomeone", date: null } as const

  it.effect("deletes what was said, and stays a day for the other person only", () =>
    Effect.gen(function* () {
      const { room, directory, sentTo, inboxes, sql, storedTables } = yield* startChat
      yield* room.handle(marek.id, say("Hi"))
      yield* room.arrived(ania.id, 1)
      yield* room.handle(ania.id, { _tag: "Read", seq: 1 })
      yield* room.handle(ania.id, keep(true))
      yield* room.handle(marek.id, keep(true))
      yield* TestClock.adjust("40 days")
      yield* Ref.set(sentTo, [])
      yield* room.handle(ania.id, goodbye)

      assert.deepStrictEqual(yield* Ref.get(sentTo), [
        [marek.id, said],
        [ania.id, { _tag: "Ended" }],
      ])
      for (const table of ["messages", "reads", "arrivals"]) {
        assert.lengthOf(yield* sql`SELECT 1 FROM ${sql(table)}`, 0)
      }
      assert.isUndefined(inboxes.get(ania.id))
      assert.deepInclude(inboxes.get(marek.id), { saidGoodbye: true, unread: 0, yourTurn: false })
      assert.deepStrictEqual(yield* directory.listFor(ania.id), [])
      assert.strictEqual((yield* directory.listFor(marek.id)).length, 1)
      yield* Effect.flip(room.enter(ania.id))
      yield* Effect.flip(room.handle(ania.id, say("Wait")))

      yield* TestClock.adjust("23 hours")
      assert.deepStrictEqual(yield* room.enter(marek.id), said)
      yield* TestClock.adjust("1 hour")
      yield* Effect.flip(room.enter(marek.id))
      assert.deepStrictEqual(yield* directory.listFor(marek.id), [])
      assert.strictEqual(yield* storedTables, 0)
    }).pipe(Effect.scoped),
  )

  it.effect("goes for good once it was seen, and nobody can answer it", () =>
    Effect.gen(function* () {
      const { room, directory, sentTo, inboxes, storedTables } = yield* startChat
      // Not a goodbye yet, so this does nothing.
      yield* room.handle(marek.id, { _tag: "GoodbyeSeen" })
      yield* room.handle(ania.id, goodbye)
      yield* room.handle(marek.id, say("But why?"))
      yield* room.handle(marek.id, keep(true))
      yield* room.handle(marek.id, { _tag: "Goodbye", line: "noMatch" })
      assert.deepStrictEqual((yield* Ref.get(sentTo)).slice(2), [
        [marek.id, said],
        [marek.id, said],
        [marek.id, said],
      ])
      yield* room.handle(marek.id, { _tag: "GoodbyeSeen" })
      assert.strictEqual(yield* storedTables, 0)
      assert.strictEqual(inboxes.size, 0)
      assert.deepStrictEqual(yield* directory.listFor(marek.id), [])
    }).pipe(Effect.scoped),
  )
})

const HOUR = Duration.toMillis("1 hour")
const MINUTE = Duration.toMillis("1 minute")
const spot = { latitude: 52.2297, longitude: 21.0122 }
const plan = { startsAt: 48 * HOUR, idea: "coffee", place: "By the river", spot } as const
const askOut = (
  change: {
    readonly startsAt?: number
    readonly times?: ReadonlyArray<number>
    readonly place?: string
    readonly spot?: null
    readonly insteadOf?: DateId
  } = {},
) => {
  const id = DateId.make(crypto.randomUUID())
  const { startsAt } = { ...plan, ...change }
  const all = { ...plan, times: [startsAt], insteadOf: null, ...change }
  return { _tag: "AskForDate", id, ...all } satisfies ChatAction
}

/** A chat in which both agreed to meet at this time. */
const agreeAt = Effect.fnUntraced(function* (startsAt: number) {
  const started = yield* startChat
  const { room } = started
  const ask = askOut({ startsAt })
  const { id } = ask
  yield* room.handle(ania.id, ask)
  yield* room.handle(marek.id, { _tag: "AnswerDate", id, yes: true, startsAt: null })
  const dateFor = (userId: UserId) =>
    room
      .enter(userId)
      .pipe(Effect.map((event) => (event._tag === "Opened" ? event.status.date : null)))
  return { ...started, id, dateFor }
})
/** In 48 hours, which is one in the night in Warsaw. */
const agreeOnDate = Effect.suspend(() => agreeAt(plan.startsAt))

describe("a date", () => {
  it.effect("keeps the chat open until 24 hours after it", () =>
    Effect.gen(function* () {
      const { room, directory, inboxes, dateFor, storedTables } = yield* agreeOnDate
      assert.deepInclude(yield* dateFor(ania.id), { ...plan, state: "agreed", askedBy: ania.id })
      assert.nestedPropertyVal(yield* room.enter(ania.id), "status.endsAt", 72 * HOUR)
      assert.strictEqual((yield* directory.listFor(marek.id))[0]?.endsAt, 72 * HOUR)
      assert.deepInclude(inboxes.get(marek.id), {
        endsAt: 72 * HOUR,
        date: { startsAt: 48 * HOUR, asks: null },
      })
      yield* TestClock.adjust("71 hours")
      yield* room.enter(marek.id)
      yield* TestClock.adjust("1 hour")
      assert.strictEqual(yield* storedTables, 0)
    }).pipe(Effect.scoped),
  )

  it.effect("waits for an answer, and only from the other person", () =>
    Effect.gen(function* () {
      const { room, inboxes, sentTo } = yield* startChat
      const ask = askOut()
      yield* room.handle(ania.id, ask)
      assert.deepInclude(inboxes.get(marek.id), {
        unread: 1,
        date: { startsAt: plan.startsAt, asks: "answer" },
      })
      assert.deepInclude(inboxes.get(ania.id), { unread: 0, date: null })
      yield* room.handle(ania.id, { _tag: "AnswerDate", id: ask.id, yes: true, startsAt: null })
      assert.nestedPropertyVal(yield* room.enter(ania.id), "status.date.state", "asked")

      // Two questions at once would leave open which one a yes is for.
      const other = askOut()
      yield* room.handle(marek.id, other)
      assert.deepStrictEqual((yield* Ref.get(sentTo)).at(-1), [
        marek.id,
        { _tag: "DateRefused", id: other.id, reason: "taken" },
      ])
      yield* room.handle(marek.id, { _tag: "AnswerDate", id: ask.id, yes: false, startsAt: null })
      assert.deepInclude(inboxes.get(ania.id), { unread: 1, date: null })
      assert.deepInclude(inboxes.get(marek.id), { unread: 0, date: null })
      yield* room.handle(ania.id, read(0))
      assert.deepInclude(inboxes.get(ania.id), { unread: 0 })
      assert.nestedPropertyVal(yield* room.enter(ania.id), "status.endsAt", 24 * HOUR)
      yield* room.handle(marek.id, other)
      assert.nestedPropertyVal(yield* room.enter(ania.id), "status.date.askedBy", marek.id)
    }).pipe(Effect.scoped),
  )

  it.effect("can be offered at several times, and one tap picks one", () =>
    Effect.gen(function* () {
      const { room, inboxes } = yield* startChat
      const times = [30 * HOUR, 48 * HOUR, 60 * HOUR]
      const ask = askOut({ startsAt: 60 * HOUR, times: [48 * HOUR, 60 * HOUR, 30 * HOUR] })
      yield* room.handle(ania.id, ask)
      const asked = { state: "asked", startsAt: 60 * HOUR, times, instead: false } as const
      const dateNow = Effect.map(room.enter(marek.id), (event) =>
        event._tag === "Opened" ? event.status.date : null,
      )
      assert.deepInclude(yield* dateNow, asked)
      const pick = (startsAt: number) =>
        room.handle(marek.id, { _tag: "AnswerDate", id: ask.id, yes: true, startsAt })
      // Nobody offered that one, and later the first of them is over.
      yield* pick(31 * HOUR)
      assert.deepInclude(yield* dateNow, asked)
      yield* room.handle(ania.id, { _tag: "Keep", keep: true })
      yield* room.handle(marek.id, { _tag: "Keep", keep: true })
      yield* TestClock.adjust("30 hours")
      yield* pick(30 * HOUR)
      assert.deepInclude(yield* dateNow, asked)
      assert.nestedPropertyVal(inboxes.get(marek.id), "date.asks", "answer")
      yield* pick(48 * HOUR)
      assert.deepInclude(yield* dateNow, {
        state: "agreed",
        startsAt: 48 * HOUR,
        stillOnFrom: 42 * HOUR,
        howFrom: 51 * HOUR,
      })
      assert.deepInclude(inboxes.get(ania.id)?.date, { startsAt: 48 * HOUR })
    }).pipe(Effect.scoped),
  )

  it.effect("is over as a question when all of its times are", () =>
    Effect.gen(function* () {
      const { room, sentTo } = yield* startChat
      yield* TestClock.adjust("2 hours")
      const refusal = Effect.map(Ref.get(sentTo), (all) => all.at(-1)?.[1])
      const gone = askOut({ startsAt: 2 * HOUR, times: [HOUR, 2 * HOUR] })
      yield* room.handle(ania.id, gone)
      assert.deepInclude(yield* refusal, { id: gone.id, reason: "time" })
      const far = askOut({ times: [3 * HOUR, 15 * 24 * HOUR] })
      yield* room.handle(ania.id, far)
      assert.deepInclude(yield* refusal, { id: far.id, reason: "time" })
      // Offered without a connection, and one of them passed meanwhile.
      yield* room.handle(ania.id, askOut({ startsAt: 5 * HOUR, times: [HOUR, 5 * HOUR] }))
      assert.deepNestedPropertyVal(yield* room.enter(marek.id), "status.date.times", [5 * HOUR])
    }).pipe(Effect.scoped),
  )

  it.effect("can be answered with another time, which takes the place of the first", () =>
    Effect.gen(function* () {
      const { room, inboxes, sentTo } = yield* startChat
      const first = askOut()
      const changed = askOut({ startsAt: 50 * HOUR })
      yield* room.handle(ania.id, first)
      yield* room.handle(ania.id, changed)
      // It answers what is no longer asked.
      const late = askOut({ insteadOf: first.id })
      yield* room.handle(marek.id, late)
      assert.deepInclude((yield* Ref.get(sentTo)).at(-1)?.[1], { id: late.id, reason: "taken" })

      const other = askOut({ startsAt: 52 * HOUR, insteadOf: changed.id })
      yield* room.handle(marek.id, other)
      const now = yield* room.enter(ania.id)
      assert.nestedPropertyVal(now, "status.date.id", other.id)
      assert.nestedPropertyVal(now, "status.date.instead", true)
      assert.nestedPropertyVal(inboxes.get(ania.id), "date.asks", "answer")
      assert.nestedPropertyVal(inboxes.get(marek.id), "date", null)
      yield* room.handle(marek.id, {
        _tag: "AnswerDate",
        id: changed.id,
        yes: true,
        startsAt: 50 * HOUR,
      })
      const again = askOut({ startsAt: 53 * HOUR })
      yield* room.handle(marek.id, again)
      assert.nestedPropertyVal(yield* room.enter(ania.id), "status.date.startsAt", 53 * HOUR)
      assert.nestedPropertyVal(yield* room.enter(ania.id), "status.date.instead", true)
      yield* room.handle(marek.id, { _tag: "CancelDate", id: again.id })
      yield* room.handle(ania.id, askOut())
      assert.nestedPropertyVal(yield* room.enter(ania.id), "status.date.instead", false)
    }).pipe(Effect.scoped),
  )

  it.effect("can be changed and taken back until there is an answer, but not all day long", () =>
    Effect.gen(function* () {
      const { room, sentTo } = yield* startChat
      yield* TestClock.adjust("1 minute")
      const refusal = Effect.map(Ref.get(sentTo), (all) => all.at(-1)?.[1])
      const late = askOut({ startsAt: 60_000 })
      yield* room.handle(ania.id, late)
      assert.deepInclude(yield* refusal, { id: late.id, reason: "time" })
      const far = askOut({ startsAt: 15 * 24 * HOUR })
      yield* room.handle(ania.id, far)
      assert.deepInclude(yield* refusal, { id: far.id, reason: "time" })

      const ask = askOut()
      yield* room.handle(ania.id, ask)
      yield* room.handle(ania.id, ask)
      yield* room.handle(ania.id, { _tag: "CancelDate", id: ask.id })
      assert.nestedPropertyVal(yield* room.enter(marek.id), "status.date", null)
      yield* room.handle(marek.id, { _tag: "AnswerDate", id: ask.id, yes: true, startsAt: null })
      assert.nestedPropertyVal(yield* room.enter(marek.id), "status.date", null)
      for (let n = 2; n <= DATES_A_DAY; n++) {
        yield* room.handle(ania.id, askOut({ place: `Place ${n}` }))
      }
      assert.nestedPropertyVal(yield* room.enter(marek.id), "status.date.place", "Place 5")
      const extra = askOut()
      yield* room.handle(ania.id, extra)
      assert.deepInclude(yield* refusal, { id: extra.id, reason: "tooMany" })
    }).pipe(Effect.scoped),
  )

  it.effect("can be cancelled, and leaves a day to find another one", () =>
    Effect.gen(function* () {
      const { room, id, dateFor, directory, inboxes } = yield* agreeOnDate
      yield* TestClock.adjust("40 hours")
      yield* room.handle(marek.id, { _tag: "CancelDate", id })
      assert.deepInclude(yield* dateFor(ania.id), { state: "cancelled", endedBy: marek.id })
      assert.deepInclude(inboxes.get(ania.id), { unread: 1, date: null, endsAt: 64 * HOUR })
      assert.strictEqual((yield* directory.listFor(ania.id))[0]?.endsAt, 64 * HOUR)
      yield* TestClock.adjust("24 hours")
      assert.strictEqual(inboxes.size, 0)
    }).pipe(Effect.scoped),
  )

  it.effect("asks on the day whether it is still on, unless they have just agreed", () =>
    Effect.gen(function* () {
      const { room, id, dateFor, inboxes } = yield* agreeOnDate
      yield* room.handle(ania.id, { _tag: "ConfirmDate", id })
      assert.deepStrictEqual((yield* dateFor(ania.id))?.coming, [])
      yield* TestClock.adjust("42 hours")
      assert.nestedPropertyVal(inboxes.get(ania.id), "date.asks", "stillOn")
      yield* room.handle(ania.id, { _tag: "ConfirmDate", id })
      assert.nestedPropertyVal(inboxes.get(ania.id), "date.asks", null)
      assert.nestedPropertyVal(inboxes.get(marek.id), "date.asks", "stillOn")
      assert.deepStrictEqual((yield* dateFor(marek.id))?.coming, [ania.id])
      yield* TestClock.adjust("6 hours")
      assert.nestedPropertyVal(inboxes.get(marek.id), "date", null)

      const today = yield* startChat
      const now = 48 * HOUR
      const ask = askOut({ startsAt: now + 5 * HOUR })
      yield* today.room.handle(ania.id, ask)
      yield* today.room.handle(marek.id, {
        _tag: "AnswerDate",
        id: ask.id,
        yes: true,
        startsAt: null,
      })
      assert.nestedPropertyVal(yield* today.room.enter(ania.id), "status.date.stillOnFrom", null)
    }).pipe(Effect.scoped),
  )

  it.effect("reminds whoever hasn't said that they come, once and three hours before", () =>
    Effect.gen(function* () {
      // It begins at one in the afternoon in Warsaw.
      const { room, id, phones } = yield* agreeAt(60 * HOUR)
      yield* TestClock.adjust("56 hours")
      yield* room.handle(ania.id, { _tag: "ConfirmDate", id })
      assert.deepStrictEqual(phones, [])
      yield* TestClock.adjust("1 hour")
      assert.deepStrictEqual(phones, [[marek.id, "reminder", 60 * HOUR]])
      yield* room.handle(marek.id, say("See you soon"))
      yield* TestClock.adjust("2 hours")
      assert.lengthOf(phones, 1)
    }).pipe(Effect.scoped),
  )

  it.effect("reminds the evening before when it begins in the morning, and asks then too", () =>
    Effect.gen(function* () {
      // At eleven in Warsaw, so the evening is 15 hours before.
      const { inboxes, phones } = yield* agreeAt(58 * HOUR)
      yield* TestClock.adjust("42 hours")
      assert.nestedPropertyVal(inboxes.get(ania.id), "date.asks", null)
      yield* TestClock.adjust("1 hour")
      assert.nestedPropertyVal(inboxes.get(ania.id), "date.asks", "stillOn")
      assert.sameDeepMembers(phones, [
        [ania.id, "reminder", 58 * HOUR],
        [marek.id, "reminder", 58 * HOUR],
      ])
    }).pipe(Effect.scoped),
  )

  it.effect("reminds nobody after it was cancelled, just agreed on, or while a chat rests", () =>
    Effect.gen(function* () {
      const cancelled = yield* agreeAt(60 * HOUR)
      yield* cancelled.room.handle(marek.id, { _tag: "CancelDate", id: cancelled.id })
      const resting = yield* agreeAt(60 * HOUR)
      yield* Ref.set(resting.standing, "paused")
      yield* resting.room.lookAgain
      const late = yield* agreeAt(5 * HOUR)
      yield* TestClock.adjust("59 hours")
      assert.deepStrictEqual(cancelled.phones, [[ania.id, "cancelled", 60 * HOUR]])
      assert.deepStrictEqual(resting.phones, [])
      assert.deepStrictEqual(late.phones, [])
    }).pipe(Effect.scoped),
  )

  it.effect("tells only the other one's phone that it is cancelled, and only once", () =>
    Effect.gen(function* () {
      const { room, id, phones, quietly, inboxesDown } = yield* agreeOnDate
      yield* Ref.set(inboxesDown, true)
      yield* room.handle(marek.id, { _tag: "CancelDate", id })
      assert.deepStrictEqual(phones, [])
      yield* Ref.set(inboxesDown, false)
      yield* TestClock.adjust("1 minute")
      yield* room.handle(marek.id, { _tag: "CancelDate", id })
      yield* TestClock.adjust("1 hour")
      assert.deepStrictEqual(phones, [[ania.id, "cancelled", plan.startsAt]])
      // Not "New message" as well.
      assert.deepStrictEqual(quietly, [ania.id])

      const asked = yield* startChat
      const ask = askOut({ startsAt: 60 * HOUR })
      yield* asked.room.handle(ania.id, ask)
      yield* asked.room.handle(ania.id, { _tag: "CancelDate", id: ask.id })
      assert.deepStrictEqual(asked.phones, [])
    }).pipe(Effect.scoped),
  )

  it.effect("counts when it is cancelled less than a day before, also by a goodbye", () =>
    Effect.gen(function* () {
      const early = yield* agreeAt(40 * HOUR)
      const late = yield* agreeAt(40 * HOUR)
      const unsafe = yield* agreeAt(40 * HOUR)
      const left = yield* agreeAt(40 * HOUR)
      const blocked = yield* agreeAt(40 * HOUR)
      yield* TestClock.adjust("16 hours")
      yield* early.room.handle(marek.id, { _tag: "CancelDate", id: early.id })
      yield* TestClock.adjust("1 minute")
      const cancel = { _tag: "CancelDate", id: late.id, warned: true } as const
      yield* Ref.set(late.listDown, true)
      yield* late.room.handle(marek.id, cancel)
      assert.deepStrictEqual(late.lateCancels, [])
      yield* Ref.set(late.listDown, false)
      yield* TestClock.adjust("1 minute")
      yield* late.room.handle(marek.id, cancel)
      yield* unsafe.room.handle(marek.id, { ...cancel, id: unsafe.id, notSafe: true })
      yield* left.room.handle(ania.id, { _tag: "Goodbye", line: "noMatch" })
      yield* Ref.set(blocked.standing, "gone")
      yield* blocked.room.lookAgain

      const startsAt = 40 * HOUR
      const byMarek = { date: late.id, by: marek.id, other: ania.id, startsAt, warned: true }
      assert.deepStrictEqual(late.lateCancels, [{ ...byMarek, cancelledAt: 16 * HOUR + MINUTE }])
      assert.lengthOf(left.lateCancels, 1)
      assert.deepInclude(left.lateCancels[0], { by: ania.id, other: marek.id, warned: false })
      for (const { lateCancels } of [early, unsafe, blocked]) {
        assert.deepStrictEqual(lateCancels, [])
      }
    }).pipe(Effect.scoped),
  )

  it.effect("can't be new while one of the two cancelled too many, but an agreed one stays", () =>
    Effect.gen(function* () {
      const { room, noDates, sentTo } = yield* startChat
      const ask = askOut()
      yield* room.handle(ania.id, ask)
      const until = 10 * HOUR
      // It happened in another chat, and nobody told this one.
      yield* Ref.set(noDates, [{ by: marek.id, until }])
      const yes = { _tag: "AnswerDate", id: ask.id, yes: true, startsAt: null } as const
      yield* room.handle(marek.id, yes)
      const opened = yield* room.enter(ania.id)
      assert.nestedPropertyVal(opened, "status.date.state", "asked")
      assert.deepNestedPropertyVal(opened, "status.noDates", [{ by: marek.id, until }])
      const other = askOut({ insteadOf: ask.id })
      yield* room.handle(ania.id, other)
      assert.deepStrictEqual((yield* Ref.get(sentTo)).at(-1), [
        ania.id,
        { _tag: "DateRefused", id: other.id, reason: "taken" },
      ])
      yield* room.handle(marek.id, say("Sorry"))
      yield* Ref.set(noDates, [])
      yield* room.handle(marek.id, yes)
      yield* Ref.set(noDates, [{ by: marek.id, until }])
      const after = yield* room.enter(ania.id)
      assert.nestedPropertyVal(after, "status.date.state", "agreed")
      assert.nestedPropertyVal(after, "status.paused", false)
    }).pipe(Effect.scoped),
  )

  it.effect("is cancelled by a goodbye or a block before it, but not later", () =>
    Effect.gen(function* () {
      const left = yield* agreeOnDate
      yield* left.room.handle(marek.id, { _tag: "Goodbye", line: "noMatch" })
      yield* left.room.handle(ania.id, { _tag: "GoodbyeSeen" })
      assert.deepStrictEqual(left.phones, [[ania.id, "cancelled", plan.startsAt]])

      // Pushes knows who has blocked whom, and tells only the other one.
      const blocked = yield* agreeOnDate
      yield* Ref.set(blocked.standing, "gone")
      yield* blocked.room.lookAgain
      assert.sameDeepMembers(blocked.phones, [
        [ania.id, "cancelled", plan.startsAt],
        [marek.id, "cancelled", plan.startsAt],
      ])

      const begun = yield* agreeOnDate
      yield* begun.room.handle(ania.id, keep(true))
      yield* TestClock.adjust("49 hours")
      begun.phones.length = 0
      yield* begun.room.handle(marek.id, { _tag: "Goodbye", line: "noMatch" })
      yield* TestClock.adjust("1 hour")
      assert.deepStrictEqual(begun.phones, [])
    }).pipe(Effect.scoped),
  )

  it.effect("knows who has arrived, only around its time", () =>
    Effect.gen(function* () {
      const { room, id, dateFor, inboxes } = yield* agreeOnDate
      const here = { _tag: "ImHere", id } as const
      const hereBy = Effect.map(dateFor(marek.id), (date) => date?.hereBy)
      yield* TestClock.adjust("45 hours")
      yield* room.handle(ania.id, here)
      assert.deepStrictEqual(yield* hereBy, [])
      yield* TestClock.adjust("150 minutes")
      yield* room.handle(marek.id, read(0))
      yield* room.handle(ania.id, here)
      yield* room.handle(ania.id, here)
      assert.deepStrictEqual(yield* hereBy, [ania.id])
      assert.nestedPropertyVal(inboxes.get(ania.id), "date.asks", null)
      assert.deepInclude(inboxes.get(ania.id), { unread: 0 })
      assert.deepInclude(inboxes.get(marek.id), { unread: 1 })
      yield* TestClock.adjust("119 minutes")
      yield* room.handle(marek.id, here)
      assert.deepStrictEqual(yield* hereBy, [ania.id, marek.id])
    }).pipe(Effect.scoped),
  )

  it.effect("doesn't count someone who comes much too late", () =>
    Effect.gen(function* () {
      const { room, id, dateFor } = yield* agreeOnDate
      yield* TestClock.adjust("50 hours")
      yield* room.handle(ania.id, { _tag: "ImHere", id })
      assert.deepStrictEqual((yield* dateFor(ania.id))?.hereBy, [])
    }).pipe(Effect.scoped),
  )

  it.effect("lets whoever waited there for 20 minutes say that nobody came", () =>
    Effect.gen(function* () {
      const { room, id, dateFor, inboxes, missed, sentTo } = yield* agreeOnDate
      const didNotCome = { _tag: "TheyDidNotCome", id } as const
      yield* TestClock.adjust("47 hours")
      yield* TestClock.adjust("30 minutes")
      yield* room.handle(ania.id, { _tag: "ImHere", id })
      // Coming early doesn't make the other one late.
      const until = plan.startsAt + 20 * MINUTE
      assert.deepStrictEqual((yield* dateFor(marek.id))?.waiting, { by: ania.id, until })
      yield* TestClock.adjust("49 minutes")
      yield* room.handle(ania.id, didNotCome)
      yield* TestClock.adjust("1 minute")
      yield* room.handle(marek.id, didNotCome)
      assert.strictEqual(missed.size, 0)

      yield* room.handle(marek.id, read(0))
      const before = inboxes.get(marek.id)
      yield* room.handle(ania.id, didNotCome)
      const { startsAt, place } = plan
      assert.deepStrictEqual(
        [...missed.values()],
        [
          {
            date: id,
            about: marek.id,
            saidBy: ania.id,
            startsAt,
            place,
            hereAt: startsAt - 30 * MINUTE,
            saidAt: until,
            leftAt: null,
          },
        ],
      )
      assert.deepStrictEqual((yield* Ref.get(sentTo)).at(-2), [
        ania.id,
        { _tag: "OutcomeSaved", id, outcome: "theyDidNotCome" },
      ])
      // The other one hears of it the next day, and not from the chat.
      assert.deepStrictEqual(inboxes.get(marek.id), before)
      assert.notInclude(JSON.stringify(yield* room.enter(marek.id)), "theyDidNotCome")

      yield* TestClock.adjust("5 minutes")
      yield* room.handle(marek.id, { _tag: "ImHere", id })
      assert.strictEqual(missed.size, 0)
      yield* TestClock.adjust("3 hours")
      assert.nestedPropertyVal(inboxes.get(ania.id), "date.asks", "howItWent")
    }).pipe(Effect.scoped),
  )

  it.effect("doesn't keep who missed it in a chat that both keep", () =>
    Effect.gen(function* () {
      const { room, id, missed, sql } = yield* agreeOnDate
      for (const { id: person } of [ania, marek]) yield* room.handle(person, keep(true))
      yield* TestClock.adjust("48 hours")
      yield* room.handle(ania.id, { _tag: "ImHere", id })
      yield* TestClock.adjust("20 minutes")
      yield* room.handle(ania.id, { _tag: "TheyDidNotCome", id })
      const notes = Effect.all([
        sql`SELECT 1 FROM date_missed`,
        sql`SELECT 1 FROM told WHERE who = 'missed'`,
      ])
      assert.deepStrictEqual(
        (yield* notes).map((rows) => rows.length),
        [1, 1],
      )
      yield* TestClock.adjust("24 hours")
      assert.deepStrictEqual(yield* notes, [[], []])
      assert.strictEqual(missed.size, 1)
    }).pipe(Effect.scoped),
  )

  it.effect("can't be left with a goodbye once the other one is there", () =>
    Effect.gen(function* () {
      const goodbye = { _tag: "Goodbye", line: "badTime" } as const
      const { room, id, inboxes, missed, sql } = yield* agreeOnDate
      yield* TestClock.adjust("48 hours")
      yield* room.handle(ania.id, { _tag: "ImHere", id })
      yield* TestClock.adjust("2 minutes")
      yield* room.handle(marek.id, goodbye)
      const left = yield* room.enter(ania.id)
      const now = plan.startsAt + 2 * MINUTE
      assert.nestedPropertyVal(left, "date.waiting.until", now)
      assert.deepInclude(inboxes.get(ania.id), { saidGoodbye: true, date: null, unread: 0 })
      yield* room.handle(ania.id, { _tag: "TheyDidNotCome", id })
      assert.deepInclude(missed.get(id), { about: marek.id, saidAt: now, leftAt: now })
      assert.nestedPropertyVal(yield* room.enter(ania.id), "date", null)
      yield* room.handle(ania.id, { _tag: "GoodbyeSeen" })
      assert.strictEqual(missed.size, 1)

      assert.strictEqual((yield* sql`SELECT 1 FROM sqlite_master WHERE name = 'dates'`).length, 0)
    }).pipe(Effect.scoped),
  )

  it.effect("without a place on the map has nothing to arrive at", () =>
    Effect.gen(function* () {
      const { room } = yield* startChat
      const ask = askOut({ spot: null })
      yield* room.handle(ania.id, ask)
      yield* room.handle(marek.id, { _tag: "AnswerDate", id: ask.id, yes: true, startsAt: null })
      yield* TestClock.adjust("48 hours")
      yield* room.handle(ania.id, { _tag: "ImHere", id: ask.id })
      assert.nestedPropertyVal(yield* room.enter(ania.id), "status.date.hereBy.length", 0)
    }).pipe(Effect.scoped),
  )

  it.effect("forgets where it was a day later", () =>
    Effect.gen(function* () {
      const { room, id, dateFor, sql } = yield* agreeOnDate
      const points = Effect.map(sql`SELECT 1 FROM date_spots`, (rows) => rows.length)
      yield* room.handle(ania.id, keep(true))
      yield* room.handle(marek.id, keep(true))
      yield* TestClock.adjust("48 hours")
      yield* room.handle(ania.id, { _tag: "ImHere", id })
      yield* TestClock.adjust("23 hours")
      assert.strictEqual(yield* points, 1)
      yield* TestClock.adjust("1 hour")
      assert.strictEqual(yield* points, 0)
      assert.deepInclude(yield* dateFor(ania.id), { spot: null, hereBy: [], place: plan.place })
    }).pipe(Effect.scoped),
  )

  it.effect("forgets where it was as soon as it is cancelled", () =>
    Effect.gen(function* () {
      const { room, id, sql } = yield* agreeOnDate
      yield* room.handle(marek.id, { _tag: "CancelDate", id })
      assert.strictEqual((yield* sql`SELECT 1 FROM date_spots`).length, 0)
    }).pipe(Effect.scoped),
  )

  it.effect("tells nobody how it went for the other, unless both liked it", () =>
    Effect.gen(function* () {
      const { room, id, inboxes, events, directory } = yield* agreeOnDate
      const liked = { _tag: "SayHowItWent", id, outcome: "liked" } as const
      yield* room.handle(ania.id, liked)
      assert.deepInclude(yield* room.enter(ania.id), { outcome: null })
      yield* TestClock.adjust("51 hours")
      assert.nestedPropertyVal(inboxes.get(ania.id), "date.asks", "howItWent")

      const before = inboxes.get(marek.id)
      const seenByMarek = yield* room.enter(marek.id)
      yield* Ref.set(events, [])
      yield* room.handle(ania.id, liked)
      assert.deepInclude(yield* room.enter(ania.id), { outcome: "liked" })
      assert.strictEqual(inboxes.get(ania.id)?.date, null)
      assert.deepStrictEqual(inboxes.get(marek.id), before)
      assert.deepStrictEqual(yield* room.enter(marek.id), seenByMarek)
      assert.deepStrictEqual(yield* Ref.get(events), [])

      yield* room.handle(marek.id, liked)
      const opened = yield* room.enter(ania.id)
      assert.nestedPropertyVal(opened, "status.date.bothLiked", true)
      assert.nestedPropertyVal(opened, "status.endsAt", null)
      assert.deepInclude(inboxes.get(ania.id), { unread: 1, endsAt: null })
      yield* TestClock.adjust("100 hours")
      assert.strictEqual((yield* directory.listFor(ania.id))[0]?.endsAt, null)
      // The next one can be planned.
      yield* room.handle(marek.id, askOut({ startsAt: 200 * HOUR }))
      assert.nestedPropertyVal(yield* room.enter(ania.id), "status.date.state", "asked")
    }).pipe(Effect.scoped),
  )

  it.effect("ends the chat a day later when only one of them liked it", () =>
    Effect.gen(function* () {
      const { room, id, storedTables } = yield* agreeOnDate
      yield* TestClock.adjust("51 hours")
      yield* room.handle(ania.id, { _tag: "SayHowItWent", id, outcome: "liked" })
      yield* room.handle(marek.id, { _tag: "SayHowItWent", id, outcome: "notForMe" })
      // The first answer counts.
      yield* room.handle(marek.id, { _tag: "SayHowItWent", id, outcome: "liked" })
      assert.nestedPropertyVal(yield* room.enter(ania.id), "status.date.bothLiked", false)
      yield* TestClock.adjust("21 hours")
      assert.strictEqual(yield* storedTables, 0)
    }).pipe(Effect.scoped),
  )

  it.effect("lets someone who liked it pick badges once, and tells nobody", () =>
    Effect.gen(function* () {
      const { room, id, picks, events, sentTo } = yield* agreeOnDate
      const pick = (badges: ReadonlyArray<Badge>) => ({ _tag: "PickBadges", id, badges }) as const
      yield* room.handle(ania.id, pick(["funny"]))
      yield* TestClock.adjust("51 hours")
      yield* room.handle(ania.id, pick(["funny"]))
      yield* room.handle(ania.id, { _tag: "SayHowItWent", id, outcome: "liked" })
      yield* room.handle(marek.id, { _tag: "SayHowItWent", id, outcome: "notForMe" })
      const before = [yield* Ref.get(events), yield* Ref.get(sentTo)]
      yield* room.handle(marek.id, pick(["kind"]))
      yield* room.handle(ania.id, pick(["funny", "onTime"]))
      yield* room.handle(ania.id, pick(["smart"]))
      assert.deepStrictEqual(yield* Ref.get(picks), [[ania.id, marek.id, ["funny", "onTime"]]])
      assert.deepStrictEqual([yield* Ref.get(events), yield* Ref.get(sentTo)], before)
    }).pipe(Effect.scoped),
  )

  it.effect("asks in a kept chat too, and a goodbye ends all of it", () =>
    Effect.gen(function* () {
      const { room, id, inboxes, sql, storedTables } = yield* agreeOnDate
      yield* room.handle(ania.id, keep(true))
      yield* room.handle(marek.id, keep(true))
      yield* TestClock.adjust("42 hours")
      assert.nestedPropertyVal(inboxes.get(marek.id), "date.asks", "stillOn")
      yield* room.handle(ania.id, { _tag: "CancelDate", id })
      assert.nestedPropertyVal(yield* room.enter(ania.id), "status.endsAt", null)

      yield* room.handle(ania.id, askOut({ startsAt: 90 * HOUR }))
      yield* room.handle(ania.id, { _tag: "Goodbye", line: "badTime" })
      assert.deepStrictEqual(yield* sql`SELECT * FROM dates`, [])
      assert.deepInclude(inboxes.get(marek.id), { saidGoodbye: true, date: null })
      yield* TestClock.adjust("24 hours")
      assert.strictEqual(yield* storedTables, 0)
    }).pipe(Effect.scoped),
  )

  it.effect("ends with the chat when one of them blocks the other", () =>
    Effect.gen(function* () {
      const { room, standing, inboxes, storedTables } = yield* agreeOnDate
      yield* Ref.set(standing, "gone")
      yield* room.lookAgain
      assert.strictEqual(inboxes.size, 0)
      assert.strictEqual(yield* storedTables, 0)
      yield* TestClock.adjust("50 hours")
      assert.strictEqual(inboxes.size, 0)
    }).pipe(Effect.scoped),
  )

  it.effect("is in the copy for a report, but not how it went", () =>
    Effect.gen(function* () {
      const { room, id } = yield* agreeOnDate
      yield* room.handle(marek.id, { _tag: "CancelDate", id })
      yield* room.handle(marek.id, askOut({ place: "At my place" }))
      // Nor where on the map it was.
      const { spot: _, ...said } = plan
      const asked = { ...said, times: [plan.startsAt], askedAt: 0, endedBy: null }
      assert.deepStrictEqual((yield* room.copyFor(ania.id)).dates, [
        { ...asked, askedBy: ania.id, state: "cancelled", endedBy: marek.id },
        { ...asked, askedBy: marek.id, state: "asked", place: "At my place" },
      ])
    }).pipe(Effect.scoped),
  )

  it.effect("still asks on the day after the time of the chat stood still", () =>
    Effect.gen(function* () {
      const { room, inboxes, standing } = yield* agreeOnDate
      yield* Ref.set(standing, "stopped")
      yield* room.lookAgain
      assert.deepInclude(inboxes.get(marek.id), { date: null })
      yield* TestClock.adjust("20 hours")
      yield* Ref.set(standing, "open")
      yield* room.lookAgain
      assert.deepInclude(inboxes.get(marek.id), { endsAt: 92 * HOUR })
      yield* TestClock.adjust("22 hours")
      assert.nestedPropertyVal(inboxes.get(marek.id), "date.asks", "stillOn")
    }).pipe(Effect.scoped),
  )

  it.effect("rests while the chat is paused", () =>
    Effect.gen(function* () {
      const { room, standing, inboxes } = yield* startChat
      yield* Ref.set(standing, "paused")
      yield* room.lookAgain
      yield* room.handle(ania.id, askOut())
      assert.nestedPropertyVal(yield* room.enter(ania.id), "status.date", null)
      assert.deepInclude(inboxes.get(marek.id), { date: null })
    }).pipe(Effect.scoped),
  )
})

describe("what a chat says for the score", () => {
  /** Who did what. The ids and times are checked on their own. */
  const saidIn = (notes: ReadonlyArray<ScoreNote>) =>
    notes.map(({ person, kind }) => [person === ania.id ? "Ania" : "Marek", kind])

  it.effect("is who let the other one wait until the time ran out", () =>
    Effect.gen(function* () {
      const { room, scoreNotes } = yield* startChat
      yield* room.handle(marek.id, say("Hi"))
      yield* TestClock.adjust("1 hour")
      yield* room.handle(ania.id, say("Hi!"))
      assert.lengthOf(scoreNotes, 0)
      yield* TestClock.adjust("23 hours")
      assert.sameDeepMembers(saidIn(scoreNotes), [
        ["Ania", "answered"],
        ["Marek", "ignored"],
      ])
      // Nothing in them tells that the two belong together.
      assert.strictEqual(new Set(scoreNotes.map(({ id }) => id)).size, 2)
      assert.isTrue(scoreNotes.every(({ id }) => !id.includes(chat.id)))
    }).pipe(Effect.scoped),
  )

  it.effect("leaves nothing in a kept chat that leads to the notes", () =>
    Effect.gen(function* () {
      const { room, scoreNotes, sql } = yield* startChat
      yield* room.handle(ania.id, keep(true))
      yield* room.handle(marek.id, keep(true))
      yield* TestClock.adjust("1 minute")
      assert.lengthOf(scoreNotes, 2)
      const left = yield* sql`SELECT DISTINCT id, kind, at, sent FROM score_notes`
      assert.deepStrictEqual([...left], [{ id: "", kind: "", at: 0, sent: 1 }])
    }).pipe(Effect.scoped),
  )

  it.effect("is good for both when the last message came shortly before the end", () =>
    Effect.gen(function* () {
      const { room, scoreNotes } = yield* startChat
      yield* room.handle(marek.id, say("Hi"))
      yield* room.handle(ania.id, say("Hi!"))
      yield* TestClock.adjust("20 hours")
      yield* room.handle(ania.id, say("Are you there?"))
      yield* TestClock.adjust("4 hours")
      assert.sameDeepMembers(saidIn(scoreNotes), [
        ["Ania", "answered"],
        ["Marek", "answered"],
      ])
    }).pipe(Effect.scoped),
  )

  it.effect("is nothing after a goodbye, a block, a pause, or without a word", () =>
    Effect.gen(function* () {
      const left = yield* startChat
      yield* left.room.handle(marek.id, say("Hi"))
      yield* TestClock.adjust("10 hours")
      yield* left.room.handle(ania.id, { _tag: "Goodbye", line: "noMatch" })

      const blocked = yield* startChat
      yield* blocked.room.handle(marek.id, say("Hi"))
      yield* TestClock.adjust("10 hours")
      yield* Ref.set(blocked.standing, "gone")
      yield* blocked.room.lookAgain

      const stopped = yield* startChat
      yield* stopped.room.handle(marek.id, say("Hi"))
      yield* Ref.set(stopped.standing, "stopped")
      yield* stopped.room.lookAgain
      yield* TestClock.adjust("1 hour")
      yield* Ref.set(stopped.standing, "open")
      yield* stopped.room.lookAgain

      const silent = yield* startChat
      yield* TestClock.adjust("3 days")
      for (const { scoreNotes, storedTables } of [left, blocked, stopped, silent]) {
        assert.strictEqual(yield* storedTables, 0)
        assert.lengthOf(scoreNotes, 0)
      }
    }).pipe(Effect.scoped),
  )

  it.effect("is nothing about a note with a diamond that got no answer", () =>
    Effect.gen(function* () {
      const id = MessageId.make(crypto.randomUUID())
      const note = { id, from: ania.id, text: "which class is it?" }
      const { scoreNotes, storedTables } = yield* startWith({ ...chat, note })
      yield* TestClock.adjust("24 hours")
      assert.strictEqual(yield* storedTables, 0)
      assert.lengthOf(scoreNotes, 0)
    }).pipe(Effect.scoped),
  )

  it.effect("is good once both keep the chat, whatever comes later", () =>
    Effect.gen(function* () {
      const { room, scoreNotes } = yield* startChat
      yield* room.handle(ania.id, keep(true))
      assert.lengthOf(scoreNotes, 0)
      yield* room.handle(marek.id, keep(true))
      const good = [
        ["Ania", "answered"],
        ["Marek", "answered"],
      ]
      assert.sameDeepMembers(saidIn(scoreNotes), good)
      yield* room.handle(ania.id, say("Hi"))
      yield* TestClock.adjust("9 days")
      yield* room.end
      assert.sameDeepMembers(saidIn(scoreNotes), good)
    }).pipe(Effect.scoped),
  )

  it.effect("is that both came to their date, once", () =>
    Effect.gen(function* () {
      const { room, scoreNotes, id } = yield* agreeOnDate
      const now = yield* Clock.currentTimeMillis
      yield* TestClock.adjust(plan.startsAt - now)
      yield* room.handle(ania.id, { _tag: "ImHere", id })
      assert.lengthOf(scoreNotes, 0)
      yield* room.handle(marek.id, { _tag: "ImHere", id })
      const both = [
        ["Ania", "came"],
        ["Marek", "came"],
        ["Ania", "answered"],
        ["Marek", "answered"],
      ]
      assert.sameDeepMembers(saidIn(scoreNotes), both)
      yield* TestClock.adjust("4 hours")
      yield* room.handle(ania.id, { _tag: "SayHowItWent", id, outcome: "liked" })
      yield* room.handle(marek.id, { _tag: "SayHowItWent", id, outcome: "notForMe" })
      yield* room.handle(ania.id, say("Hi"))
      yield* TestClock.adjust("9 days")
      assert.sameDeepMembers(saidIn(scoreNotes), both)
    }).pipe(Effect.scoped),
  )
})

describe("a note with a diamond", () => {
  const id = MessageId.make("6f7a3c1e-58c8-4f0e-8a5b-2f6f0a3a7c12")
  const noted = { ...chat, note: { id, from: ania.id, text: "which class is it?" } }
  const statusFor = (room: ChatRoom["Service"], userId: UserId) =>
    Effect.map(room.enter(userId), (event) => (event._tag === "Opened" ? event.status : null))

  it.effect("is the first message, and its sender waits for the answer", () =>
    Effect.gen(function* () {
      const { room, directory, events, inboxes, messagesFor } = yield* startWith(noted)
      const isUnanswered = (userId: UserId) =>
        Effect.map(directory.listFor(userId), ([listed]) => listed?.unanswered)
      assert.deepStrictEqual(yield* messagesFor(marek.id), ["which class is it?"])
      assert.deepInclude(inboxes.get(marek.id), { unread: 1, isNew: true, yourTurn: true })
      assert.deepInclude(inboxes.get(marek.id), { silence: null })
      assert.deepInclude(inboxes.get(ania.id), { unread: 0, yourTurn: false, silence: "waiting" })
      assert.isTrue(yield* isUnanswered(ania.id))
      assert.isFalse(yield* isUnanswered(marek.id))

      yield* room.handle(ania.id, say("hello??"))
      yield* room.open(noted)
      assert.deepStrictEqual(yield* messagesFor(marek.id), ["which class is it?"])
      assert.deepInclude(yield* statusFor(room, ania.id), { waitsFor: marek.id })

      yield* Ref.set(events, [])
      yield* room.handle(marek.id, say("salsa"))
      assert.sameMembers(
        (yield* Ref.get(events)).map(({ _tag }) => _tag),
        ["StatusChanged", "MessageAdded"],
      )
      assert.deepInclude(yield* statusFor(room, ania.id), { waitsFor: null })
      assert.deepInclude(inboxes.get(ania.id), { silence: null })
      assert.isFalse(yield* isUnanswered(ania.id))
      yield* room.handle(ania.id, say("teach me"))
      assert.lengthOf(yield* messagesFor(marek.id), 3)
    }).pipe(Effect.scoped),
  )

  it.effect("holds back photos and clips of its sender too, and each of them is an answer", () =>
    Effect.gen(function* () {
      const { room } = yield* startWith(noted)
      const refused = yield* Effect.flip(room.addPhoto(ania.id, photo()))
      assert.strictEqual(refused._tag, "ChatPaused")
      const unheard = yield* Effect.flip(room.addClip(ania.id, clip()))
      assert.strictEqual(unheard._tag, "ChatPaused")
      yield* room.addPhoto(marek.id, photo())
      assert.deepInclude(yield* statusFor(room, ania.id), { waitsFor: null })
      yield* room.addPhoto(ania.id, photo())

      const other = yield* startWith(noted)
      yield* other.room.addClip(marek.id, clip())
      yield* other.room.addClip(ania.id, clip("circle"))
    }).pipe(Effect.scoped),
  )

  it.effect("has to be answered before its sender asks for a date, and a date is an answer", () =>
    Effect.gen(function* () {
      const { room } = yield* startWith(noted)
      yield* room.handle(ania.id, askOut())
      assert.deepInclude(yield* statusFor(room, marek.id), { waitsFor: marek.id, date: null })
      yield* room.handle(marek.id, askOut({ startsAt: 0 }))
      assert.deepInclude(yield* statusFor(room, marek.id), { waitsFor: marek.id, date: null })
      yield* room.handle(marek.id, askOut())
      const status = yield* statusFor(room, ania.id)
      assert.strictEqual(status?.waitsFor, null)
      assert.strictEqual(status?.date?.askedBy, marek.id)
    }).pipe(Effect.scoped),
  )

  it.effect("disappears after a day like any other chat", () =>
    Effect.gen(function* () {
      const { room, inboxes, storedTables } = yield* startWith(noted)
      yield* TestClock.adjust("24 hours")
      yield* Effect.flip(room.enter(marek.id))
      assert.strictEqual(inboxes.size, 0)
      assert.strictEqual(yield* storedTables, 0)
    }).pipe(Effect.scoped),
  )
})

describe("the copy of an ended chat", () => {
  const startCopied = startWith(chat, true)
  const goodbye: ChatAction = { _tag: "Goodbye", line: "noMatch" }

  it.effect("has what was said after the chat is gone, and only then", () =>
    Effect.gen(function* () {
      const { untilCopied, room, copies, copied, files, storedTables } = yield* startCopied
      yield* room.handle(ania.id, say("Hi from Ania"))
      const voice = clip()
      yield* room.addClip(marek.id, voice)
      yield* room.handle(marek.id, { _tag: "Words", id: voice.id, words: "Hello there" })
      const picture = photo()
      yield* room.addPhoto(ania.id, picture)
      assert.strictEqual(copied.files.size, 0)

      yield* TestClock.adjust(CHAT_LIFETIME)
      yield* untilCopied
      assert.strictEqual(yield* storedTables, 0)
      assert.strictEqual(files.size, 0)
      assert.deepStrictEqual(yield* copies.between(marek.id, ania.id), [chat.id])
      const copy = yield* copies.open(chat.id, 200)
      assert.deepStrictEqual(copy?.people, [ania, marek])
      assert.strictEqual(copy?.endedAt, Duration.toMillis(CHAT_LIFETIME))
      assert.deepStrictEqual(
        copy?.messages.map(({ from, text, what, hasFile, words }) => [
          from,
          text,
          what,
          hasFile,
          words,
        ]),
        [
          [ania.id, "Hi from Ania", "text", false, null],
          [marek.id, "", "voice", true, "Hello there"],
          [ania.id, "", "photo", true, null],
        ],
      )
      assert.deepStrictEqual(yield* copies.file(chat.id, voice.id), voice.bytes)
      assert.deepStrictEqual(yield* copies.file(chat.id, picture.id), picture.jpeg)
      // Encrypted, so none of it can be read in the files. Something as short as "Hi" can be there by chance.
      for (const bytes of copied.files.values()) {
        assert.notInclude(new TextDecoder().decode(bytes), "Hi from Ania")
      }
    }).pipe(Effect.scoped),
  )

  it.effect("is made at once after a goodbye, also when that arrives twice", () =>
    Effect.gen(function* () {
      const { untilCopied, room, copies, files, messagesFor, storedTables, count, sql } =
        yield* startCopied
      yield* room.handle(ania.id, say("Hi"))
      yield* room.handle(ania.id, askOut())
      const voice = clip()
      yield* room.addClip(marek.id, voice)
      yield* room.handle(ania.id, goodbye)
      yield* Effect.flip(room.handle(ania.id, goodbye))
      assert.deepStrictEqual(yield* messagesFor(marek.id), [])
      assert.strictEqual((yield* sql`SELECT 1 FROM messages`).length, 0)
      yield* TestClock.adjust("1 second")
      yield* untilCopied
      assert.strictEqual(files.size, 0)
      const copy = yield* copies.open(chat.id, 200)
      assert.strictEqual(copy?.messages.length, 2)
      assert.deepInclude(copy?.dates[0], { askedBy: ania.id, place: "By the river" })
      assert.deepStrictEqual(yield* copies.file(chat.id, voice.id), voice.bytes)

      yield* room.handle(marek.id, { _tag: "GoodbyeSeen" })
      assert.strictEqual(yield* storedTables, 0)
      assert.strictEqual(yield* count("chat_copies"), 1)
      assert.deepStrictEqual(yield* copies.open(chat.id, 200), copy)
    }).pipe(Effect.scoped),
  )

  it.effect("is made after a block too, and waits while it can't be stored", () =>
    Effect.gen(function* () {
      const { untilCopied, room, copies, copied, standing, storedTables, files } =
        yield* startCopied
      yield* room.handle(ania.id, say("Hi"))
      yield* room.addPhoto(ania.id, photo())
      copied.isDown = true
      yield* Ref.set(standing, "gone")
      yield* room.lookAgain
      yield* Effect.flip(room.enter(ania.id))
      yield* TestClock.adjust("5 minutes")
      assert.isAbove(yield* storedTables, 0)
      assert.strictEqual(files.size, 1)
      copied.isDown = false
      yield* TestClock.adjust("1 minute")
      yield* untilCopied
      assert.strictEqual(yield* storedTables, 0)
      assert.strictEqual(files.size, 0)
      assert.strictEqual((yield* copies.open(chat.id, 200))?.messages.length, 2)
    }).pipe(Effect.scoped),
  )

  it.effect("leaves out pictures that were refused or that nobody has checked", () =>
    Effect.gen(function* () {
      const { untilCopied, room, copies, files } = yield* startCopied
      const refused = { ...photo(), state: "checking" as const }
      const waiting = { ...photo(), state: "checking" as const }
      yield* room.addPhoto(ania.id, refused)
      yield* room.addPhoto(ania.id, waiting)
      yield* room.decideFile(refused.id, "refused")
      yield* TestClock.adjust(CHAT_LIFETIME)
      yield* untilCopied
      const copy = yield* copies.open(chat.id, 200)
      assert.deepStrictEqual(
        copy?.messages.map(({ what, hasFile }) => [what, hasFile]),
        [
          ["photo", false],
          ["photo", false],
        ],
      )
      assert.isNull(yield* copies.file(chat.id, refused.id))
      assert.isNull(yield* copies.file(chat.id, waiting.id))
      assert.strictEqual(files.size, 0)
    }).pipe(Effect.scoped),
  )

  it.effect("of a long kept chat comes in parts, and has only its last 90 days", () =>
    Effect.gen(function* () {
      const { untilCopied, room, copies, copied, sql } = yield* startCopied
      yield* room.handle(ania.id, say("Long ago"))
      for (const { id } of [ania, marek]) yield* room.handle(id, keep(true))
      yield* TestClock.adjust(Duration.sum(COPIES_STAY, Duration.days(1)))
      const now = Duration.toMillis(COPIES_STAY)
      for (let at = 1; at <= 1200; at++) {
        yield* sql`INSERT INTO messages (id, sender, nth, text, sent_at)
          VALUES (${crypto.randomUUID()}, ${marek.id}, ${at}, ${`${at}`}, ${now})`
      }
      for (let at = 0; at < 12; at++) yield* room.addPhoto(ania.id, photo(at))
      yield* room.handle(ania.id, goodbye)
      yield* TestClock.adjust("1 second")
      yield* untilCopied
      const texts = (yield* copies.open(chat.id, 5000))?.messages.map(({ text }) => text)
      assert.strictEqual(texts?.length, 1212)
      assert.deepStrictEqual([texts?.[0], texts?.[1199]], ["1", "1200"])
      assert.strictEqual(
        [...copied.files.keys()].filter((key) => key.includes("/files/")).length,
        12,
      )
      assert.isBelow((yield* copies.open(chat.id, 10))?.messages.length ?? 0, 500)
    }).pipe(Effect.scoped),
  )

  it.effect("is not made without a key, and not for an empty chat", () =>
    Effect.gen(function* () {
      const off = yield* startChat
      yield* off.room.handle(ania.id, say("Hi"))
      const empty = yield* startCopied
      yield* TestClock.adjust(CHAT_LIFETIME)
      yield* Effect.all([off.untilCopied, empty.untilCopied])
      for (const { count, copied, storedTables } of [off, empty]) {
        assert.strictEqual(yield* count("chat_copies"), 0)
        assert.strictEqual(copied.files.size, 0)
        assert.strictEqual(yield* storedTables, 0)
      }
    }).pipe(Effect.scoped),
  )

  it.effect("is not made when one of the two agreed only after the chat began", () =>
    Effect.gen(function* () {
      const { untilCopied, room, copied, count, database, files } = yield* startCopied
      yield* room.handle(ania.id, say("Hi"))
      yield* room.addPhoto(ania.id, photo())
      yield* database`UPDATE consents SET given_at = 1 WHERE user_id = ${marek.id}`
      yield* TestClock.adjust(CHAT_LIFETIME)
      yield* untilCopied
      assert.strictEqual(yield* count("chat_copies"), 0)
      assert.strictEqual(copied.files.size, 0)
      assert.strictEqual(files.size, 0)
    }).pipe(Effect.scoped),
  )

  it.effect("goes after 90 days, unless a case holds it", () =>
    Effect.gen(function* () {
      const { untilCopied, room, copies, copied, count } = yield* startCopied
      yield* room.handle(ania.id, say("Hi"))
      yield* TestClock.adjust(CHAT_LIFETIME)
      yield* untilCopied
      yield* TestClock.adjust(Duration.subtract(COPIES_STAY, Duration.minutes(1)))
      yield* copies.cleanUp
      assert.isTrue(yield* copies.hold(chat.id, "Ola", "The police asked"))
      yield* TestClock.adjust("10 days")
      yield* copies.cleanUp
      assert.isNotNull(yield* copies.open(chat.id, 200))
      assert.isTrue(yield* copies.release(chat.id))
      yield* copies.cleanUp
      assert.isNull(yield* copies.open(chat.id, 200))
      assert.strictEqual(yield* count("chat_copies"), 0)
      assert.strictEqual(copied.files.size, 0)
      assert.isFalse(yield* copies.hold(chat.id, "Ola", "Too late"))
    }).pipe(Effect.scoped),
  )

  it.effect("goes 30 days after a withdrawn consent, but not sooner for a deleted account", () =>
    Effect.gen(function* () {
      const { untilCopied, room, copies, count, database } = yield* startCopied
      for (const { id, name } of [ania, marek]) {
        yield* database`INSERT INTO "user" ("id", "name", "email", "emailVerified", "createdAt", "updatedAt")
          VALUES (${id}, ${name}, ${id}, 0, '', '')`
      }
      yield* room.handle(ania.id, say("Hi"))
      yield* TestClock.adjust(CHAT_LIFETIME)
      yield* untilCopied
      yield* database`DELETE FROM "user" WHERE "id" = ${ania.id}`
      yield* copies.cleanUp
      yield* TestClock.adjust("40 days")
      yield* copies.cleanUp
      assert.strictEqual(yield* count("chat_copies"), 1)
      yield* database`UPDATE consents SET withdrawn_at = 1 WHERE user_id = ${marek.id}`
      yield* copies.cleanUp
      yield* TestClock.adjust("29 days")
      yield* copies.cleanUp
      assert.strictEqual(yield* count("chat_copies"), 1)
      yield* TestClock.adjust("1 day")
      yield* copies.cleanUp
      assert.strictEqual(yield* count("chat_copies"), 0)
    }).pipe(Effect.scoped),
  )

  it.effect("goes on time also when the database has forgotten it", () =>
    Effect.gen(function* () {
      const { untilCopied, room, copies, copied, database } = yield* startCopied
      yield* room.handle(ania.id, say("Hi"))
      yield* TestClock.adjust(CHAT_LIFETIME)
      yield* untilCopied
      yield* database`DELETE FROM chat_copies`
      yield* copies.cleanUp
      assert.isAbove(copied.files.size, 0)
      yield* TestClock.adjust(Duration.sum(COPIES_STAY, Duration.days(1)))
      yield* copies.cleanUp
      assert.strictEqual(copied.files.size, 0)
    }).pipe(Effect.scoped),
  )
})

describe("the keys of copies", () => {
  const key = (letter: string) => btoa(letter.repeat(32))
  it.effect("can be changed, and old copies still open", () =>
    Effect.gen(function* () {
      const old = yield* readCopyKeys(Redacted.make(`1:${key("a")}`))
      const both = yield* readCopyKeys(Redacted.make(`2:${key("b")}, 1:${key("a")}`))
      const [first] = old
      if (first === undefined) return assert.fail("No key was read")
      const sealed = yield* seal(first, "one", new Uint8Array([1, 2, 3]))
      assert.deepStrictEqual(yield* unseal(both, "one", sealed), new Uint8Array([1, 2, 3]))
      // Not under another name, and not without its key.
      assert.isTrue(Exit.isFailure(yield* Effect.exit(unseal(both, "two", sealed))))
      assert.isTrue(Exit.isFailure(yield* Effect.exit(unseal(both.slice(0, 1), "one", sealed))))
    }),
  )

  it.effect("are refused when something is wrong with them, without repeating them", () =>
    Effect.gen(function* () {
      const short = btoa("short")
      for (const text of [key("a"), `0:${key("a")}`, `1:${short}`, `1:${key("a")},1:${key("b")}`]) {
        const { message } = yield* Effect.flip(readCopyKeys(Redacted.make(text)))
        assert.notInclude(message, key("a"))
        assert.notInclude(message, short)
      }
      assert.deepStrictEqual(yield* readCopyKeys(Redacted.make("")), [])
    }),
  )
})
