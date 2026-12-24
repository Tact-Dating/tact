import {
  type ChatCommand,
  type ChatEvent,
  ChatId,
  type ChatStatus,
  MESSAGE_LIMITS,
  Message,
  MessageId,
  Person,
  UserId,
} from "@tact/api"
import { Clock, Context, Duration, Effect, Layer, Option, Schema, Semaphore } from "effect"
import { SqlClient } from "effect/sql"
import { ChatDirectory, type NewChat } from "./ChatDirectory.ts"

export const CHAT_LIFETIME = Duration.hours(24)

/** How long to wait before another try when the chat list could not be updated. */
export const RETRY_AFTER = Duration.minutes(1)

/** Older messages stay stored, but the app can't load them yet. */
export const MESSAGES_ON_OPEN = 200

/** What a chat needs from the Durable Object it lives in. */
export class ChatHost extends Context.Service<
  ChatHost,
  {
    /** Runs `ChatRoom.onAlarm` at this time. Replaces the previous alarm. */
    readonly setAlarm: (at: number) => Effect.Effect<void>
    readonly clearAlarm: Effect.Effect<void>
    /** Sends to both people, on every phone that has the chat open. */
    readonly broadcast: (event: ChatEvent) => Effect.Effect<void>
    /** Tells everyone that the chat is over and disconnects them. */
    readonly disconnect: Effect.Effect<void>
    /** Deletes everything this chat has stored. */
    readonly wipe: Effect.Effect<void>
  }
>()("@tact/server/ChatHost") {}

/** Counts what a person sends in all their chats together. */
export class AllChats extends Context.Service<
  AllChats,
  {
    /** Counts one message. Above 0 it was not counted, and says how long to wait. */
    readonly countMessage: (userId: UserId) => Effect.Effect<number>
  }
>()("@tact/server/AllChats") {}

/**
 * There is no such chat for this person: it ended, never existed, or is someone
 * else's. The three look the same on purpose.
 */
export class ChatNotFound extends Schema.TaggedError<ChatNotFound>()("ChatNotFound", {}) {}

/** This person is over one of the limits, so the message was not stored. */
export class TooManyMessages extends Schema.TaggedError<TooManyMessages>()("TooManyMessages", {
  id: MessageId,
  /** Milliseconds until there is room for another message. */
  retryAfter: Schema.Int,
}) {}

const ChatRow = Schema.Struct({
  people: Schema.fromJsonString(Schema.Tuple([Person, Person])),
  id: ChatId,
  ends_at: Schema.NullOr(Schema.Int),
  paused: Schema.BooleanFromBit,
})

const MessageRow = Schema.Struct({
  id: Message.fields.id,
  seq: Schema.Int,
  sender: UserId,
  text: Schema.String,
  sent_at: Schema.Int,
})

const decodeChats = Schema.decodeUnknownEffect(Schema.Array(ChatRow))
const decodeMessages = Schema.decodeUnknownEffect(Schema.Array(MessageRow))
const decodeKeeps = Schema.decodeUnknownEffect(Schema.Array(Schema.Struct({ person: UserId })))

const decodeTimes = Schema.decodeUnknownEffect(Schema.Array(Schema.Struct({ sent_at: Schema.Int })))

const toMessage = (row: typeof MessageRow.Type): Message => ({
  id: row.id,
  seq: row.seq,
  from: row.sender,
  text: row.text,
  sentAt: row.sent_at,
})

/** One chat between two people. It deletes itself unless both agree to keep it. */
export class ChatRoom extends Context.Service<
  ChatRoom,
  {
    readonly open: (chat: NewChat) => Effect.Effect<{ readonly endsAt: number | null }>
    readonly enter: (userId: UserId) => Effect.Effect<ChatEvent, ChatNotFound>
    readonly handle: (
      userId: UserId,
      command: ChatCommand,
    ) => Effect.Effect<void, ChatNotFound | TooManyMessages>
    /**
     * Looks up whether both people can still chat. The chat stops while one of them
     * can't, and ends when one of the accounts is deleted.
     */
    readonly lookAgain: Effect.Effect<void>
    readonly onAlarm: Effect.Effect<void>
  }
>()("@tact/server/ChatRoom") {
  static readonly layer = (options: { readonly lifetime: Duration.Duration }) =>
    Layer.effect(
      ChatRoom,
      Effect.gen(function* () {
        const sql = yield* SqlClient.SqlClient
        const host = yield* ChatHost
        const directory = yield* ChatDirectory
        const allChats = yield* AllChats
        // Asking about the other chats takes a moment. Without this, a message or
        // a "keep" could overtake the message before it.
        const oneAtATime = yield* Semaphore.make(1)

        const createTables = Effect.gen(function* () {
          yield* sql`CREATE TABLE IF NOT EXISTS chat (
            id TEXT PRIMARY KEY, people TEXT NOT NULL, ends_at INTEGER,
            paused INTEGER NOT NULL DEFAULT 0)`
          yield* sql`CREATE TABLE IF NOT EXISTS keeps (person TEXT PRIMARY KEY)`
          // `nth` counts each person's own messages. It makes checking a limit one
          // lookup, however long the chat gets.
          yield* sql`CREATE TABLE IF NOT EXISTS messages (
            seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL UNIQUE,
            sender TEXT NOT NULL, nth INTEGER NOT NULL, text TEXT NOT NULL,
            sent_at INTEGER NOT NULL, UNIQUE (sender, nth))`
        })

        // An ended chat has no tables. Creating them here would store something
        // again for every wrong chat id someone tries.
        const stored = Effect.gen(function* () {
          const tables =
            yield* sql`SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'chat'`
          if (tables.length === 0) return Option.none()
          const [chat] = yield* sql`SELECT id, people, ends_at, paused FROM chat`.pipe(
            Effect.flatMap(decodeChats),
          )
          return Option.fromUndefinedOr(chat)
        }).pipe(Effect.orDie)

        /** The chat, if it is still open and this person is in it. */
        const chatFor = Effect.fnUntraced(function* (userId: UserId) {
          const chat = Option.getOrUndefined(yield* stored)
          const now = yield* Clock.currentTimeMillis
          // The alarm can come late, so an ended chat is refused before it is deleted.
          const over = chat === undefined || (chat.ends_at !== null && chat.ends_at <= now)
          if (over || !chat.people.some((person) => person.id === userId)) {
            return yield* new ChatNotFound()
          }
          return { ...chat, now }
        })

        const keptBy = sql`SELECT person FROM keeps ORDER BY person`.pipe(
          Effect.flatMap(decodeKeeps),
          Effect.map((rows) => rows.map((row) => row.person)),
        )

        const open = Effect.fn("ChatRoom.open")(function* (chat: NewChat) {
          const existing = Option.getOrUndefined(yield* stored)
          if (existing !== undefined) return { endsAt: existing.ends_at }
          const now = yield* Clock.currentTimeMillis
          const endsAt = now + Duration.toMillis(options.lifetime)
          yield* host.setAlarm(endsAt)
          yield* createTables.pipe(Effect.orDie)
          yield* sql`INSERT INTO chat (id, people, ends_at)
            VALUES (${chat.id}, ${JSON.stringify(chat.people)}, ${endsAt})`.pipe(Effect.orDie)
          yield* directory.add(chat, now, endsAt)
          return { endsAt }
        })

        const statusOf = (chat: Pick<typeof ChatRow.Type, "ends_at" | "paused">) =>
          keptBy.pipe(
            Effect.map(
              (people): ChatStatus => ({
                endsAt: chat.ends_at,
                keptBy: people,
                paused: chat.paused,
              }),
            ),
            Effect.orDie,
          )
        const announce = (chat: Pick<typeof ChatRow.Type, "ends_at" | "paused">) =>
          Effect.flatMap(statusOf(chat), (status) =>
            host.broadcast({ _tag: "StatusChanged", status }),
          )

        const lookAgain = Effect.gen(function* () {
          const chat = Option.getOrUndefined(yield* stored)
          if (chat === undefined) return
          const standing = yield* directory.standingOf(chat.people)
          if (standing === "gone") {
            const now = yield* Clock.currentTimeMillis
            // From here on it is a chat whose time is up. The alarm is for the case
            // that this object stops halfway.
            yield* host.setAlarm(now + Duration.toMillis(RETRY_AFTER))
            yield* sql`UPDATE chat SET ends_at = ${now}`.pipe(Effect.orDie)
            return yield* onAlarm
          }
          const paused = standing === "paused"
          if (paused === chat.paused) return
          yield* sql`UPDATE chat SET paused = ${paused ? 1 : 0}`.pipe(Effect.orDie)
          yield* announce({ ...chat, paused })
        }).pipe(oneAtATime.withPermit, Effect.withSpan("ChatRoom.lookAgain"))

        const enter = Effect.fn("ChatRoom.enter")(function* (userId: UserId) {
          yield* chatFor(userId)
          // Also repairs a chat that was not told about a change.
          yield* lookAgain.pipe(
            Effect.catchCause((cause) => Effect.logError("Could not look up both people", cause)),
          )
          const chat = yield* chatFor(userId)
          const messages = yield* sql`
            SELECT * FROM (SELECT * FROM messages ORDER BY seq DESC LIMIT ${MESSAGES_ON_OPEN})
            ORDER BY seq`.pipe(Effect.flatMap(decodeMessages), Effect.orDie)
          const [a, b] = chat.people
          return {
            _tag: "Opened" as const,
            me: userId,
            peer: a.id === userId ? b : a,
            status: yield* statusOf(chat),
            messages: messages.map(toMessage),
          }
        })

        /** How long this person must wait before their next message. 0 means not at all. */
        const waitFor = Effect.fnUntraced(function* (userId: UserId, now: number) {
          let wait = 0
          for (const limit of MESSAGE_LIMITS) {
            // The oldest message that still counts when the limit is used up.
            const [oldest] = yield* sql`
              SELECT sent_at FROM messages WHERE sender = ${userId} AND nth =
                (SELECT MAX(nth) FROM messages WHERE sender = ${userId}) - ${limit.messages - 1}`.pipe(
              Effect.flatMap(decodeTimes),
            )
            if (oldest === undefined) continue
            wait = Math.max(wait, oldest.sent_at + Duration.toMillis(limit.within) - now)
          }
          return wait
        })

        const store = Effect.fnUntraced(
          function* (userId: UserId, command: Extract<ChatCommand, { _tag: "Send" }>) {
            const stored = yield* sql`SELECT 1 FROM messages WHERE id = ${command.id}`
            if (stored.length > 0) return
            const refuse = (retryAfter: number) =>
              Effect.fail(new TooManyMessages({ id: command.id, retryAfter }))
            const inThisChat = yield* waitFor(userId, yield* Clock.currentTimeMillis)
            if (inThisChat > 0) return yield* refuse(inThisChat)
            const inAllChats = yield* allChats.countMessage(userId)
            if (inAllChats > 0) return yield* refuse(inAllChats)
            // The chat can have ended while the other chats were asked.
            const { now } = yield* chatFor(userId)
            yield* sql`INSERT INTO messages (id, sender, nth, text, sent_at)
            SELECT ${command.id}, ${userId}, COALESCE(MAX(nth), 0) + 1, ${command.text}, ${now}
            FROM messages WHERE sender = ${userId}`
          },
          Effect.catchTag(["SqlError", "SchemaError"], Effect.die),
        )

        const send = Effect.fn("ChatRoom.send")(function* (
          userId: UserId,
          command: Extract<ChatCommand, { _tag: "Send" }>,
        ) {
          const chat = yield* chatFor(userId)
          // The phone keeps the message and sends it again when the chat goes on.
          if (chat.paused) return yield* announce(chat)
          yield* store(userId, command)
          // A repeat of a stored message is announced again, because the phone
          // only repeats when it did not hear back.
          const rows = yield* sql`SELECT * FROM messages WHERE id = ${command.id}`.pipe(
            Effect.flatMap(decodeMessages),
            Effect.orDie,
          )
          for (const row of rows) {
            yield* host.broadcast({ _tag: "MessageAdded", message: toMessage(row) })
          }
        })

        /** Returns the chat's id when this made both people keep it. */
        const setKeep = Effect.fn("ChatRoom.setKeep")(function* (userId: UserId, keep: boolean) {
          const chat = yield* chatFor(userId)
          // Once both agreed, the chat stays. Nobody can take that back alone.
          if (chat.ends_at === null) return
          if (chat.paused) return yield* announce(chat)
          const people = yield* sql
            .withTransaction(
              Effect.gen(function* () {
                yield* keep
                  ? sql`INSERT INTO keeps (person) VALUES (${userId}) ON CONFLICT DO NOTHING`
                  : sql`DELETE FROM keeps WHERE person = ${userId}`
                const people = yield* keptBy
                if (people.length === chat.people.length) yield* sql`UPDATE chat SET ends_at = NULL`
                return people
              }),
            )
            .pipe(Effect.orDie)
          const kept = people.length === chat.people.length
          yield* announce({ ...chat, ends_at: kept ? null : chat.ends_at })
          if (kept) return chat.id
        })

        // The alarm stays set until the chat list knows, so a failure here is
        // tried again when the alarm runs.
        const syncKept = (id: ChatId) =>
          Effect.andThen(directory.keep(id), host.clearAlarm).pipe(
            Effect.catchCause((cause) => Effect.logError("Kept chat not listed yet", cause)),
          )

        const onAlarm = Effect.gen(function* () {
          const chat = Option.getOrUndefined(yield* stored)
          if (chat === undefined) return
          if (chat.ends_at === null) return yield* directory.keep(chat.id)
          const now = yield* Clock.currentTimeMillis
          if (chat.ends_at > now) return yield* host.setAlarm(chat.ends_at)
          yield* host.disconnect
          yield* directory.remove(chat.id)
          yield* host.wipe
        }).pipe(
          Effect.catchCause((cause) =>
            Effect.gen(function* () {
              yield* Effect.logError("Chat alarm failed, trying again", cause)
              const now = yield* Clock.currentTimeMillis
              yield* host.setAlarm(now + Duration.toMillis(RETRY_AFTER))
            }),
          ),
          Effect.withSpan("ChatRoom.onAlarm"),
        )

        return ChatRoom.of({
          open,
          enter,
          handle: Effect.fnUntraced(function* (userId, command) {
            if (command._tag === "Send") {
              return yield* oneAtATime.withPermit(send(userId, command))
            }
            const kept = yield* oneAtATime.withPermit(setKeep(userId, command.keep))
            // Outside the queue, so a slow chat list doesn't hold up the messages.
            if (kept !== undefined) yield* syncKept(kept)
          }),
          lookAgain,
          onAlarm,
        })
      }),
    )
}
