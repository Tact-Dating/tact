import {
  CHAT_PHOTOS_A_DAY,
  ChatClip,
  type ChatCommand,
  type ChatDate,
  type ChatEvent,
  ChatId,
  type ChatNews,
  ChatPhoto,
  ChatStatus,
  CLIPS_A_DAY,
  ClipKind,
  chatClipPath,
  chatPhotoPath,
  type DateId,
  GoodbyeLine,
  haveMet,
  MESSAGE_LIMITS,
  MESSAGES_AT_ONCE,
  Message,
  MessageId,
  NO_RECEIPTS,
  Person,
  Receipts,
  UserId,
} from "@tact/api"
import { CopiedDate } from "@tact/api/moderation"
import { Clock, Context, Duration, Effect, Layer, Option, Schema, Semaphore, Struct } from "effect"
import { SqlClient, type SqlError } from "effect/sql"
import type { Part } from "../Files.ts"
import { ScoreKind, Scores } from "../feed/Scores.ts"
import { IGNORED_AFTER } from "../feed/score.ts"
import type { DateNews } from "../notifications/dateNews.ts"
import { Badges } from "../profiles/Badges.ts"
import { LateCancels } from "../safety/LateCancels.ts"
import { MissedDates } from "../safety/MissedDates.ts"
import { ChatCopies, COPIES_STAY, KeptMessage } from "./ChatCopies.ts"
import { ChatDirectory, type NewChat } from "./ChatDirectory.ts"
import { ChatFiles } from "./ChatFiles.ts"
import { DATE_TIMES, type DateTimes, leftWaiting, makeDates, type StoredDate } from "./Dates.ts"

export const CHAT_LIFETIME = Duration.hours(24)

/** How long to wait before another try when the chat list or an inbox could not be updated. */
export const RETRY_AFTER = Duration.minutes(1)

/**
 * While a moderator waits for a face check, a chat's time stands still. For someone who never
 * passes it, the chat ends after this long.
 */
export const STOPPED_AT_MOST = Duration.days(30)

/** How much of an ended chat is copied before its alarm rings again. Files can be large. */
const COPIED_AT_ONCE = { messages: 500, files: 10 }

/** So many of the newest messages go into a report. */
const REPORTED_MESSAGES = 200

/** What people do in a chat. Everything else a phone asks for only gets an answer. */
export type ChatAction = Exclude<ChatCommand, { readonly _tag: "Older" }>

/** What a chat needs from the Durable Object it lives in. */
export class ChatHost extends Context.Service<
  ChatHost,
  {
    /** Runs `ChatRoom.onAlarm` at this time. Replaces the previous alarm. */
    readonly setAlarm: (at: number) => Effect.Effect<void>
    /** Sends to every phone that has the chat open, of both people or only of one. */
    readonly broadcast: (event: ChatEvent, only?: UserId) => Effect.Effect<void>
    /** Tells both people, or only one, that the chat is over and disconnects them. */
    readonly disconnect: (only?: UserId) => Effect.Effect<void>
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

/** The inbox of each person, where the app sees what is new without opening a chat. */
export class Inboxes extends Context.Service<
  Inboxes,
  {
    /**
     * An inbox ignores news with a lower number than it already has. Their phones hear that
     * something is new, unless `quietly`.
     */
    readonly tell: (
      userId: UserId,
      news: ChatNews,
      number: number,
      quietly: boolean,
    ) => Effect.Effect<void>
    readonly remove: (userId: UserId, id: ChatId) => Effect.Effect<void>
  }
>()("@tact/server/Inboxes") {}

/** The phones of each person, for what they should know about a date while the app is closed. */
export class Phones extends Context.Service<
  Phones,
  {
    /** Doesn't wait for Apple and Google, and never fails. */
    readonly tellOfDate: (userId: UserId, chat: ChatId, news: DateNews) => Effect.Effect<void>
  }
>()("@tact/server/Phones") {}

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

/** One of the two can't chat right now, or a note is not answered yet, so nothing is added. */
export class ChatPaused extends Schema.TaggedError<ChatPaused>()("ChatPaused", {}) {}

/** This person sent as many photos or clips here as are allowed within a day. */
export class TooManyFiles extends Schema.TaggedError<TooManyFiles>()("TooManyFiles", {}) {}

type FileRefusal = ChatNotFound | ChatPaused | TooManyMessages | TooManyFiles

/** A row in a Durable Object can hold two million bytes. */
export const CLIP_PART = 1_000_000

/** A photo that was checked and found fine to send. */
export interface NewChatPhoto {
  readonly id: MessageId
  readonly jpeg: Uint8Array
  readonly width: number
  readonly height: number
  readonly state: ChatPhoto["state"]
  readonly blur: string | null
}

export interface NewChatClip
  extends Pick<ChatClip, "kind" | "state" | "seconds" | "bars" | "blur"> {
  readonly id: MessageId
  readonly bytes: Uint8Array
}

export type DecidedState = Exclude<ChatPhoto["state"], "checking">

/** What stands behind a message that is no text. */
type NewFile = { readonly photo: NewChatPhoto } | { readonly clip: NewChatClip }

const ChatRow = Schema.Struct({
  people: Schema.fromJsonString(Schema.Tuple([Person, Person])),
  id: ChatId,
  ends_at: Schema.NullOr(Schema.Int),
  paused: Schema.BooleanFromBit,
  /** Set while it is paused after missed dates: when to look again. Dates go on meanwhile. */
  quiet_until: Schema.NullOr(Schema.Int),
  /** Set once one of the two has said goodbye. */
  left_by: Schema.NullOr(UserId),
  line: Schema.NullOr(GoodbyeLine),
  left_at: Schema.NullOr(Schema.Int),
  /** Set while the time stands still. */
  stopped_at: Schema.NullOr(Schema.Int),
  /** When the chat would have ended. Stays set after the time started again. */
  would_end_at: Schema.NullOr(Schema.Int),
  /** Set when someone opened the chat with a diamond. */
  note_from: Schema.NullOr(UserId),
  answered: Schema.NullOr(Schema.BooleanFromBit),
})
type ChatRow = typeof ChatRow.Type

const MessageRow = Schema.Struct({
  id: Message.fields.id,
  seq: Schema.Int,
  sender: UserId,
  text: Schema.String,
  sent_at: Schema.Int,
  // All null when it is no photo.
  key: Schema.NullOr(Schema.String),
  state: Schema.NullOr(ChatPhoto.fields.state),
  width: Schema.NullOr(Schema.Int),
  height: Schema.NullOr(Schema.Int),
  blur: ChatPhoto.fields.blur,
  clip: Schema.NullOr(
    Schema.fromJsonString(
      Schema.Struct({
        ...Struct.omit(ChatClip.fields, ["path", "blur"]),
        key: Schema.String,
        length: Schema.Int,
      }),
    ),
  ),
})
type MessageRow = typeof MessageRow.Type

const decodeChats = Schema.decodeUnknownEffect(Schema.Array(ChatRow))
const decodeMessages = Schema.decodeUnknownEffect(Schema.Array(MessageRow))
const decodeNoDates = Schema.decodeUnknownEffect(ChatStatus.fields.noDates)
const decodeKeeps = Schema.decodeUnknownEffect(Schema.Array(Schema.Struct({ person: UserId })))

const decodeIds = Schema.decodeUnknownEffect(Schema.Array(Schema.Struct({ id: MessageId })))
const decodeEnded = Schema.decodeUnknownEffect(
  Schema.Array(
    Schema.Struct({
      ended_at: Schema.Int,
      dates: Schema.fromJsonString(Schema.Array(CopiedDate)),
    }),
  ),
)
const decodeToCopy = Schema.decodeUnknownEffect(
  Schema.Array(Schema.Struct({ ...KeptMessage.fields, hasFile: Schema.BooleanFromBit })),
)

const decodeLast = Schema.decodeUnknownEffect(
  Schema.Array(Schema.Struct({ sender: UserId, sent_at: Schema.Int })),
)
const decodeWrote = Schema.decodeUnknownEffect(
  Schema.Array(Schema.Struct({ sender: UserId, sent_at: Schema.Int })),
)
const decodeNotes = Schema.decodeUnknownEffect(
  Schema.Array(
    Schema.Struct({ id: Schema.String, person: UserId, kind: ScoreKind, at: Schema.Int }),
  ),
)
const decodeUnread = Schema.decodeUnknownEffect(
  Schema.Array(Schema.Struct({ unread: Schema.Int, opened: Schema.BooleanFromBit })),
)
const decodeSeqs = Schema.decodeUnknownEffect(Schema.Array(Schema.Struct({ seq: Schema.Int })))
const decodeReceipts = Schema.decodeUnknownEffect(Schema.Array(Receipts))
const decodeReviews = Schema.decodeUnknownEffect(
  Schema.Array(Schema.Struct({ id: MessageId, review_key: Schema.String })),
)
const decodeTold = Schema.decodeUnknownEffect(
  Schema.Array(Schema.Struct({ news: Schema.String, number: Schema.Int })),
)

/** Stands for the chat list among those who are told about changes. */
const CHAT_LIST = "list"
/** The same, for the answer to a note. */
const CHAT_LIST_ANSWER = "answer"

/** Stands for the chat itself among the notes for the score. The others are about a date. */
const THE_CHAT = "chat"

/** The same for a date that one of the two missed. */
const MISSED = "missed"

/** Whose answer a note is waiting for. */
const waitsFor = ({ people, note_from: from, answered }: ChatRow) =>
  from === null || answered ? null : (people.find(({ id }) => id !== from)?.id ?? null)

/** Whether this person can add something. Everything that goes into a chat asks this. */
const canAdd = (chat: ChatRow, userId: UserId) => {
  const expected = waitsFor(chat)
  return !chat.paused && (expected === null || expected === userId)
}

const decodeTimes = Schema.decodeUnknownEffect(Schema.Array(Schema.Struct({ sent_at: Schema.Int })))

const photoOf = (chat: ChatId, { id, key, blur, ...row }: MessageRow): ChatPhoto | null => {
  const { state, width, height } = row
  if (key === null || state === null || width === null || height === null) return null
  return { state, width, height, blur, path: `${chatPhotoPath(chat, id)}?key=${key}` }
}

const clipOf = (chat: ChatId, { id, clip, blur }: MessageRow): ChatClip | null => {
  if (clip === null) return null
  const { key, length: _, ...rest } = clip
  return { ...rest, blur, path: `${chatClipPath(chat, id)}?key=${key}` }
}

const toMessage = (chat: ChatId, row: MessageRow): Message => ({
  id: row.id,
  seq: row.seq,
  from: row.sender,
  text: row.text,
  photo: photoOf(chat, row),
  clip: clipOf(chat, row),
  sentAt: row.sent_at,
})

const toCopy = (chat: ChatId, row: MessageRow): CopiedMessage => {
  const clip = clipOf(chat, row)
  return { ...toMessage(chat, row), clip: clip && { ...clip, length: row.clip?.length ?? 0 } }
}

const decodeLengths = Schema.decodeUnknownEffect(
  Schema.Array(Schema.Struct({ length: Schema.Int, kind: ClipKind })),
)
const decodeCounts = Schema.decodeUnknownEffect(Schema.Array(Schema.Struct({ count: Schema.Int })))

/** A message in a copy for a report. Phones don't need to know how many bytes a clip has. */
export interface CopiedMessage extends Message {
  readonly clip: (ChatClip & { readonly length: number }) | null
}

/** What a report keeps of a chat. */
export interface ChatCopy {
  readonly messages: ReadonlyArray<CopiedMessage>
  readonly dates: ReadonlyArray<CopiedDate>
}
const EMPTY_COPY: ChatCopy = { messages: [], dates: [] }

/** One chat between two people. It deletes itself unless both agree to keep it. */
export class ChatRoom extends Context.Service<
  ChatRoom,
  {
    readonly open: (chat: NewChat) => Effect.Effect<{ readonly endsAt: number | null }>
    readonly enter: (userId: UserId) => Effect.Effect<ChatEvent, ChatNotFound>
    readonly handle: (
      userId: UserId,
      command: ChatAction,
    ) => Effect.Effect<void, ChatNotFound | TooManyMessages>
    /** The messages right before this one. */
    readonly older: (
      userId: UserId,
      before: number,
    ) => Effect.Effect<Extract<ChatEvent, { _tag: "OlderMessages" }>, ChatNotFound>
    /** Their phone knows about the messages up to this one, but the chat is not open there. */
    readonly arrived: (userId: UserId, seq: number) => Effect.Effect<void>
    /** Adds a photo as a message of its own. Sent twice, it is stored once. */
    readonly addPhoto: (userId: UserId, photo: NewChatPhoto) => Effect.Effect<void, FileRefusal>
    readonly addClip: (userId: UserId, clip: NewChatClip) => Effect.Effect<void, FileRefusal>
    /** How long the file behind the `path` of a clip is, once it is checked and while it is there. */
    readonly findClip: (
      id: MessageId,
      key: string,
    ) => Effect.Effect<{ readonly length: number; readonly kind: ClipKind } | null>
    /** Only for parts of CLIP_PART bytes that the file has. The last one is shorter. */
    readonly clipPart: (
      id: MessageId,
      key: string,
      part: number,
    ) => Effect.Effect<Uint8Array | null>
    /** What the `path` of a photo leads to, once it is checked and while it is there. */
    readonly openPhoto: (id: MessageId, key: string) => Effect.Effect<Uint8Array | null>
    /**
     * What a moderator decided about a photo or round video that waits. A refused one is
     * deleted, and only its message stays. Does nothing when it doesn't wait any more.
     */
    readonly decideFile: (id: MessageId, state: DecidedState) => Effect.Effect<void>
    /**
     * Looks up whether both people can still chat. The chat stops while one of them
     * can't, and ends when one of the accounts is deleted or one blocked the other.
     */
    readonly lookAgain: Effect.Effect<void>
    /** Ends the chat at once for both people, without a goodbye. */
    readonly end: Effect.Effect<void>
    /** The newest messages and dates, for a report. Empty for someone who is not in this chat. */
    readonly copyFor: (userId: UserId) => Effect.Effect<ChatCopy>
    readonly onAlarm: Effect.Effect<void>
  }
>()("@tact/server/ChatRoom") {
  static readonly layer = (options: {
    readonly lifetime: Duration.Duration
    readonly dateTimes?: DateTimes
  }) =>
    Layer.effect(
      ChatRoom,
      Effect.gen(function* () {
        const sql = yield* SqlClient.SqlClient
        const host = yield* ChatHost
        const directory = yield* ChatDirectory
        const files = yield* ChatFiles
        const allChats = yield* AllChats
        const inboxes = yield* Inboxes
        const phones = yield* Phones
        const badges = yield* Badges
        const copies = yield* ChatCopies
        const missedDates = yield* MissedDates
        const lateCancels = yield* LateCancels
        const scores = yield* Scores
        const dates = makeDates(sql, options.dateTimes ?? DATE_TIMES)
        const LIFETIME_MS = Duration.toMillis(options.lifetime)
        // Asking about the other chats takes a moment. Without this, a message or
        // a "keep" could overtake the message before it.
        const oneAtATime = yield* Semaphore.make(1)
        // Its own queue, so that a slow inbox doesn't hold up the messages.
        const tellingInTurn = yield* Semaphore.make(1)
        const copyingInTurn = yield* Semaphore.make(1)

        let hasAllTables = false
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
          // Whoever knows the key of a photo can load it. Only the two in this chat get to know it.
          // The files are in R2, see ChatFiles.ts.
          yield* sql`CREATE TABLE IF NOT EXISTS photos (
            id TEXT PRIMARY KEY, key TEXT NOT NULL, state TEXT NOT NULL,
            width INTEGER NOT NULL, height INTEGER NOT NULL)`
          yield* sql`CREATE TABLE IF NOT EXISTS clips (
            id TEXT PRIMARY KEY, key TEXT NOT NULL, kind TEXT NOT NULL, state TEXT NOT NULL,
            seconds INTEGER NOT NULL, bars TEXT NOT NULL, words TEXT, length INTEGER NOT NULL)`
          // Of photos and clips.
          yield* sql`CREATE TABLE IF NOT EXISTS blurs (id TEXT PRIMARY KEY, blur TEXT NOT NULL)`
          // Those that wait for a moderator, who gets a key of their own. The two in the chat
          // know the other one, and must not see anything with it yet.
          yield* sql`CREATE TABLE IF NOT EXISTS reviews (
            id TEXT PRIMARY KEY, review_key TEXT NOT NULL, asked INTEGER NOT NULL DEFAULT 0)`
          yield* sql`CREATE TABLE IF NOT EXISTS reads (person TEXT PRIMARY KEY, seq INTEGER NOT NULL)`
          // The same for what their phone only knows about.
          yield* sql`CREATE TABLE IF NOT EXISTS arrivals (person TEXT PRIMARY KEY, seq INTEGER NOT NULL)`
          yield* sql`CREATE TABLE IF NOT EXISTS goodbye (
            left_by TEXT PRIMARY KEY, line TEXT NOT NULL, left_at INTEGER NOT NULL)`
          yield* sql`CREATE TABLE IF NOT EXISTS stop (
            stopped_at INTEGER, would_end_at INTEGER NOT NULL)`
          yield* sql`CREATE TABLE IF NOT EXISTS quiet (
            one INTEGER PRIMARY KEY CHECK (one = 1), quiet_until INTEGER NOT NULL)`
          // Who can't plan new dates, as the database said it last.
          yield* sql`CREATE TABLE IF NOT EXISTS no_dates (
            person TEXT PRIMARY KEY, until INTEGER NOT NULL)`
          yield* sql`CREATE TABLE IF NOT EXISTS note (
            note_from TEXT PRIMARY KEY, answered INTEGER NOT NULL DEFAULT 0)`
          // What each inbox and the chat list heard last, to tell them only what changed.
          yield* sql`CREATE TABLE IF NOT EXISTS told (
            who TEXT PRIMARY KEY, news TEXT NOT NULL, number INTEGER NOT NULL)`
          // What was said in a chat that is over, until it is copied. Nobody can read it here.
          yield* sql`CREATE TABLE IF NOT EXISTS ended (
            one INTEGER PRIMARY KEY CHECK (one = 1), ended_at INTEGER NOT NULL,
            dates TEXT NOT NULL)`
          yield* sql`CREATE TABLE IF NOT EXISTS to_copy (
            seq INTEGER PRIMARY KEY, id TEXT NOT NULL, sender TEXT NOT NULL, text TEXT NOT NULL,
            sent_at INTEGER NOT NULL, what TEXT NOT NULL, has_file INTEGER NOT NULL,
            seconds INTEGER, words TEXT)`
          // What this chat says about each of the two, until the database has it. The first time
          // counts. "nothing" means that it says nothing. Once it is sent, only the mark that there
          // was something stays, so that nothing here leads to the note in the database.
          yield* sql`CREATE TABLE IF NOT EXISTS score_notes (
            about TEXT NOT NULL, person TEXT NOT NULL, id TEXT NOT NULL, kind TEXT NOT NULL,
            at INTEGER NOT NULL, sent INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (about, person))`
          yield* dates.createTables
        })

        // An ended chat has no tables. Creating them here would store something
        // again for every wrong chat id someone tries.
        const stored = Effect.gen(function* () {
          const tables =
            yield* sql`SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'chat'`
          if (tables.length === 0) return Option.none()
          // Chats from before there were goodbyes don't have all tables.
          if (!hasAllTables) yield* createTables
          hasAllTables = true
          const [chat] = yield* sql`
            SELECT id, people, ends_at, paused, left_by, line, left_at, stopped_at, would_end_at,
              note_from, answered, quiet_until
            FROM chat LEFT JOIN goodbye LEFT JOIN stop LEFT JOIN note LEFT JOIN quiet`.pipe(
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
          const isIn = chat?.people.some((person) => person.id === userId)
          if (over || !isIn || chat.left_by === userId) {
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
          const endsAt = now + (chat.lifetime ?? LIFETIME_MS)
          yield* host.setAlarm(endsAt)
          yield* createTables.pipe(Effect.orDie)
          yield* sql
            .withTransaction(
              Effect.gen(function* () {
                yield* sql`INSERT INTO chat (id, people, ends_at)
                  VALUES (${chat.id}, ${JSON.stringify(chat.people)}, ${endsAt})`
                if (chat.note === undefined) return
                const { id, from, text } = chat.note
                yield* sql`INSERT INTO note (note_from) VALUES (${from})`
                yield* sql`INSERT INTO messages (id, sender, nth, text, sent_at)
                  VALUES (${id}, ${from}, 1, ${text}, ${now})`
              }),
            )
            .pipe(Effect.orDie)
          yield* directory.add(chat, now, endsAt)
          // One of them may be unable to write right now. Entering the chat looks again too.
          yield* lookAgain.pipe(
            Effect.catchCause((cause) => Effect.logError("Could not look up both people", cause)),
          )
          return { endsAt: Option.getOrUndefined(yield* stored)?.ends_at ?? endsAt }
        })

        /** The other person's goodbye, when that is all that is left of the chat. */
        const goodbyeIn = (
          chat: Pick<ChatRow, "people" | "left_by" | "line">,
          date: ChatDate | null = null,
        ) => {
          const peer = chat.people.find((person) => person.id === chat.left_by)
          if (peer === undefined || chat.line === null) return undefined
          return { _tag: "SaidGoodbye", peer, line: chat.line, date } as const
        }
        /** The same with the date, when they left while the other one was waiting there. */
        const goodbyeTo = Effect.fnUntraced(function* (chat: ChatRow, userId: UserId) {
          if (chat.left_at === null) return goodbyeIn(chat)
          const date = (yield* Effect.orDie(dates.current))?.date ?? null
          return goodbyeIn(chat, leftWaiting(date, userId, chat.left_at))
        })

        const noDates = sql`SELECT person AS "by", until FROM no_dates ORDER BY person`.pipe(
          Effect.flatMap(decodeNoDates),
        )
        /** Asks the database who can't plan new dates. Says whether that has changed. */
        const learnNoDates = Effect.fnUntraced(function* ({ people }: ChatRow) {
          const now = yield* directory.noDatesFor(people)
          const before = yield* noDates
          if (JSON.stringify(now) === JSON.stringify(before)) return false
          yield* sql.withTransaction(
            Effect.gen(function* () {
              yield* sql`DELETE FROM no_dates`
              for (const { by, until } of now) {
                yield* sql`INSERT INTO no_dates (person, until) VALUES (${by}, ${until})`
              }
            }),
          )
          return true
        }, Effect.orDie)

        const statusOf = (chat: ChatRow) =>
          Effect.gen(function* () {
            return {
              endsAt: chat.ends_at,
              keptBy: yield* keptBy,
              paused: chat.paused,
              datesGoOn: chat.quiet_until !== null,
              waitsFor: waitsFor(chat),
              date: (yield* dates.current)?.date ?? null,
              noDates: yield* noDates,
            } satisfies ChatStatus
          }).pipe(Effect.orDie)
        const announce = (chat: ChatRow, only?: UserId) =>
          Effect.flatMap(statusOf(chat), (status) =>
            host.broadcast({ _tag: "StatusChanged", status }, only),
          )

        /** Moves the end, together with the note about why. The alarm comes first, as always. */
        const moveEnd = Effect.fnUntraced(function* (
          endsAt: number,
          note: Effect.Effect<unknown, SqlError.SqlError>,
        ) {
          yield* host.setAlarm(endsAt)
          yield* sql
            .withTransaction(Effect.andThen(note, sql`UPDATE chat SET ends_at = ${endsAt}`))
            .pipe(Effect.orDie)
          return endsAt
        })

        /** Nothing to do for a kept chat, or when only a goodbye is left. */
        const stopTime = Effect.fnUntraced(function* (chat: ChatRow) {
          if (chat.stopped_at !== null || chat.ends_at === null || chat.left_by !== null) {
            return chat.ends_at
          }
          const now = yield* Clock.currentTimeMillis
          return yield* moveEnd(
            now + Duration.toMillis(STOPPED_AT_MOST),
            Effect.andThen(
              sql`DELETE FROM stop`,
              sql`INSERT INTO stop (stopped_at, would_end_at) VALUES (${now}, ${chat.ends_at})`,
            ),
          )
        })

        /** The chat gets the time back that it had left. */
        const startTime = Effect.fnUntraced(function* (chat: ChatRow) {
          const { stopped_at: stoppedAt, would_end_at: wouldEndAt } = chat
          const isStopped = stoppedAt !== null && wouldEndAt !== null
          // While it stood, both can have decided to keep the chat.
          if (!isStopped || chat.left_by !== null || chat.ends_at === null) return chat.ends_at
          const endsAt = (yield* Clock.currentTimeMillis) + wouldEndAt - stoppedAt
          return yield* moveEnd(
            endsAt,
            sql`UPDATE stop SET stopped_at = NULL, would_end_at = ${endsAt}`,
          )
        })

        const noteFor = Effect.fnUntraced(function* (
          people: ReadonlyArray<UserId>,
          about: string,
          kind: ScoreKind | "nothing",
          at: number,
        ) {
          for (const person of people) {
            yield* sql`INSERT INTO score_notes (about, person, id, kind, at)
              VALUES (${about}, ${person}, ${crypto.randomUUID()}, ${kind}, ${at})
              ON CONFLICT DO NOTHING`
          }
        })

        /** The time of this chat ran out. Whoever left the other one waiting ignored it. */
        const noteWhoAnswered = Effect.fnUntraced(function* (chat: ChatRow, endedAt: number) {
          // Not after a goodbye, or when the two couldn't write all the time. A note with a
          // diamond that got no answer was no chat that both wanted.
          const isFair = chat.left_by === null && chat.would_end_at === null && !chat.paused
          if (!isFair || waitsFor(chat) !== null) return
          const wrote = yield* sql`
            SELECT sender, MAX(sent_at) AS sent_at FROM messages
            GROUP BY sender ORDER BY MAX(seq) DESC`.pipe(Effect.flatMap(decodeWrote))
          const [last] = wrote
          if (last === undefined) return
          const waited = endedAt - last.sent_at >= Duration.toMillis(IGNORED_AFTER)
          for (const { id } of chat.people) {
            const hasWritten = wrote.some(({ sender }) => sender === id)
            const kind =
              last.sender !== id && waited ? "ignored" : hasWritten ? "answered" : "nothing"
            yield* noteFor([id], THE_CHAT, kind, endedAt)
          }
        })

        /** What is good about a chat that goes on: both keep it, or both came to their date. */
        const noteGood = Effect.fnUntraced(function* (chat: ChatRow, stored: StoredDate | null) {
          if (chat.left_by !== null) return
          const now = yield* Clock.currentTimeMillis
          const both = chat.people.map(({ id }) => id)
          const met =
            stored?.date.state === "agreed" &&
            (stored.date.hereBy.length === both.length ||
              both.every((id) => {
                const outcome = stored.outcomeOf(id)
                return outcome !== null && haveMet(outcome)
              }))
          if (met) yield* noteFor(both, stored.date.id, "came", now)
          if (met || chat.ends_at === null) yield* noteFor(both, THE_CHAT, "answered", now)
        })

        const sendNotes = Effect.gen(function* () {
          const notes = yield* sql`
            SELECT id, person, kind, at FROM score_notes
            WHERE sent = 0 AND kind <> 'nothing'`.pipe(Effect.flatMap(decodeNotes))
          for (const note of notes) {
            yield* scores.note(note)
            yield* sql`UPDATE score_notes SET sent = 1, id = '', kind = '', at = 0
              WHERE id = ${note.id}`
          }
        })

        const endNow = Effect.gen(function* () {
          const now = yield* Clock.currentTimeMillis
          const chat = Option.getOrUndefined(yield* stored)
          // Otherwise someone would wait there for a person who has blocked them. Whoever ended
          // it themselves isn't told, see Pushes.ts. Only once, also when this is tried again.
          if (chat !== undefined && (chat.ends_at === null || chat.ends_at > now)) {
            const both = chat.people.map(({ id }) => id)
            yield* dates.callOff(both, now).pipe(Effect.orDie)
            // It didn't run out, so nobody let the other one wait.
            yield* noteFor(both, THE_CHAT, "nothing", now).pipe(Effect.orDie)
          }
          // From here on it is a chat whose time is up. The alarm is for the case
          // that this object stops halfway.
          yield* host.setAlarm(now + Duration.toMillis(RETRY_AFTER))
          yield* sql`UPDATE chat SET ends_at = ${now}`.pipe(Effect.orDie)
          yield* onAlarm
        })

        const lookAgain: Effect.Effect<void> = Effect.gen(function* () {
          const chat = Option.getOrUndefined(yield* stored)
          if (chat === undefined) return
          const standing = yield* directory.standingOf(chat.people)
          if (standing === "gone") {
            yield* endNow
            return
          }
          const quietUntil = typeof standing === "object" ? standing.quietUntil : null
          const stops = standing === "stopped" || quietUntil !== null
          const endsAt = yield* stops ? stopTime(chat) : startTime(chat)
          const paused = standing !== "open"
          const learned = yield* learnNoDates(chat)
          const isSame = paused === chat.paused && quietUntil === chat.quiet_until && !learned
          if (isSame && endsAt === chat.ends_at) return
          yield* sql
            .withTransaction(
              Effect.gen(function* () {
                yield* sql`UPDATE chat SET paused = ${paused ? 1 : 0}`
                yield* sql`DELETE FROM quiet`
                if (quietUntil === null) return
                yield* sql`INSERT INTO quiet (one, quiet_until) VALUES (1, ${quietUntil})`
              }),
            )
            .pipe(Effect.orDie)
          // Moving the end has set the alarm for that, but a date may have something to say before.
          yield* setNextAlarm
          yield* announce({ ...chat, paused, quiet_until: quietUntil, ends_at: endsAt })
        }).pipe(
          oneAtATime.withPermit,
          Effect.andThen(Effect.suspend(() => tellAll)),
          Effect.withSpan("ChatRoom.lookAgain"),
        )

        // Without the pictures themselves, which would all be in memory at once.
        const messageColumns = sql.literal(
          `messages.id, seq, sender, text, sent_at,
            photos.key, photos.state, photos.width, photos.height, blur,
            CASE WHEN clips.id IS NOT NULL THEN json_object('key', clips.key, 'kind', kind,
              'state', clips.state, 'seconds', seconds, 'bars', bars, 'words', words,
              'length', length) END AS clip`,
        )
        const withFiles = sql.literal(
          `LEFT JOIN photos ON photos.id = messages.id LEFT JOIN clips ON clips.id = messages.id
            LEFT JOIN blurs ON blurs.id = messages.id`,
        )

        /** The newest messages, or those right before one, from the oldest to the newest. */
        const messagesBefore = (before: number | null, count: number) =>
          sql`
            SELECT ${messageColumns}
            FROM (
              SELECT * FROM messages WHERE ${before} IS NULL OR seq < ${before}
              ORDER BY seq DESC LIMIT ${count}
            ) AS messages
            ${withFiles} ORDER BY seq`.pipe(Effect.flatMap(decodeMessages), Effect.orDie)

        /** What a phone shows at once. One more than that tells whether there is more. */
        const pageBefore = (chat: ChatId, before: number | null) =>
          messagesBefore(before, MESSAGES_AT_ONCE + 1).pipe(
            Effect.map((rows) => ({
              messages: rows.slice(-MESSAGES_AT_ONCE).map((row) => toMessage(chat, row)),
              hasOlder: rows.length > MESSAGES_AT_ONCE,
            })),
          )

        const copyFor = Effect.fn("ChatRoom.copyFor")((userId: UserId) =>
          chatFor(userId).pipe(
            Effect.flatMap(({ id }) =>
              Effect.all({
                messages: Effect.map(messagesBefore(null, REPORTED_MESSAGES), (all) =>
                  all.map((row) => toCopy(id, row)),
                ),
                dates: Effect.orDie(dates.asked),
              }),
            ),
            Effect.catchTag("ChatNotFound", () => Effect.succeed(EMPTY_COPY)),
          ),
        )

        /** The newest message that this person got from the other one, up to a number. */
        const newestFor = Effect.fnUntraced(function* (userId: UserId, upTo: number | null) {
          const [newest] = yield* sql`
            SELECT seq FROM messages
            WHERE sender <> ${userId} AND (${upTo} IS NULL OR seq <= ${upTo})
            ORDER BY seq DESC LIMIT 1`.pipe(Effect.flatMap(decodeSeqs))
          return newest?.seq ?? 0
        })

        /** How far this person got with what the other one wrote. */
        const receiptsBy = Effect.fnUntraced(function* (userId: UserId) {
          const [last = NO_RECEIPTS] = yield* sql`
            SELECT COALESCE((SELECT seq FROM reads WHERE person = ${userId}), 0) AS read,
              COALESCE((SELECT seq FROM arrivals WHERE person = ${userId}), 0) AS arrived`.pipe(
            Effect.flatMap(decodeReceipts),
          )
          return {
            arrived: yield* newestFor(userId, Math.max(last.arrived, last.read)),
            read: yield* newestFor(userId, last.read),
          } satisfies Receipts
        })

        /** Notes how far someone got, and tells the other person when that is news. */
        const noteReceipt = Effect.fnUntraced(function* (
          chat: ChatRow,
          userId: UserId,
          table: "reads" | "arrivals",
          seq: number,
        ) {
          const before = yield* receiptsBy(userId)
          // No phone can have a message that isn't written yet.
          yield* sql`INSERT INTO ${sql(table)} (person, seq)
            VALUES (${userId}, MIN(${seq}, (SELECT COALESCE(MAX(seq), 0) FROM messages)))
            ON CONFLICT (person) DO UPDATE SET seq = MAX(seq, excluded.seq)`
          const receipts = yield* receiptsBy(userId)
          if (receipts.arrived === before.arrived && receipts.read === before.read) return
          const writer = chat.people.find(({ id }) => id !== userId)
          if (writer) yield* host.broadcast({ _tag: "ReceiptsChanged", receipts }, writer.id)
        }, Effect.orDie)

        const arrived = Effect.fn("ChatRoom.arrived")(
          function* (userId: UserId, seq: number) {
            const chat = yield* chatFor(userId)
            if (goodbyeIn(chat) === undefined) yield* noteReceipt(chat, userId, "arrivals", seq)
          },
          // It ended in the meantime.
          Effect.catchTag("ChatNotFound", () => Effect.void),
        )

        const enter = Effect.fn("ChatRoom.enter")(function* (userId: UserId) {
          yield* chatFor(userId)
          // Also repairs a chat that was not told about a change.
          yield* lookAgain.pipe(
            Effect.catchCause((cause) => Effect.logError("Could not look up both people", cause)),
          )
          const chat = yield* chatFor(userId)
          const goodbye = yield* goodbyeTo(chat, userId)
          if (goodbye !== undefined) return goodbye
          const [a, b] = chat.people
          const date = yield* dates.current.pipe(Effect.orDie)
          return {
            _tag: "Opened" as const,
            me: userId,
            peer: a.id === userId ? b : a,
            status: yield* statusOf(chat),
            ...(yield* pageBefore(chat.id, null)),
            outcome: date?.outcomeOf(userId) ?? null,
            receipts: yield* receiptsBy(a.id === userId ? b.id : a.id).pipe(Effect.orDie),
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

        /** The file itself doesn't count, because it can be sent again after a lost answer. */
        const checkFilesToday = Effect.fnUntraced(function* (userId: UserId, file: NewFile) {
          const [files, id, most] =
            "photo" in file
              ? [sql`photos`, file.photo.id, CHAT_PHOTOS_A_DAY]
              : [
                  sql`(SELECT id FROM clips WHERE kind = ${file.clip.kind})`,
                  file.clip.id,
                  CLIPS_A_DAY[file.clip.kind],
                ]
          const dayAgo = (yield* Clock.currentTimeMillis) - Duration.toMillis("1 day")
          const [sent] = yield* sql`
            SELECT COUNT(*) AS count FROM ${files} JOIN messages USING (id)
            WHERE sender = ${userId} AND sent_at > ${dayAgo} AND id <> ${id}`.pipe(
            Effect.flatMap(decodeCounts),
            Effect.orDie,
          )
          if ((sent?.count ?? 0) >= most) return yield* new TooManyFiles()
        })

        const storePhoto = ({ id, width, height, state }: NewChatPhoto) =>
          sql`INSERT INTO photos (id, key, state, width, height) VALUES
            (${id}, ${crypto.randomUUID()}, ${state}, ${width}, ${height})`

        const storeClip = ({ id, kind, state, seconds, bars, bytes }: NewChatClip) =>
          sql`INSERT INTO clips (id, key, kind, state, seconds, bars, length) VALUES
            (${id}, ${crypto.randomUUID()}, ${kind}, ${state}, ${seconds}, ${bars}, ${bytes.length})`

        const storeBlur = ({ id, blur }: NewChatPhoto | NewChatClip) =>
          blur === null
            ? Effect.void
            : Effect.asVoid(sql`INSERT INTO blurs (id, blur) VALUES (${id}, ${blur})`)

        const storeReview = ({ id, state }: NewChatPhoto | NewChatClip) =>
          state === "checking"
            ? Effect.asVoid(
                sql`INSERT INTO reviews (id, review_key) VALUES (${id}, ${crypto.randomUUID()})`,
              )
            : Effect.void

        const store = Effect.fnUntraced(
          function* (userId: UserId, id: MessageId, text: string, file?: NewFile) {
            const stored = yield* sql`SELECT 1 FROM messages WHERE id = ${id}`
            if (stored.length > 0) return
            const refuse = (retryAfter: number) =>
              Effect.fail(new TooManyMessages({ id, retryAfter }))
            const inThisChat = yield* waitFor(userId, yield* Clock.currentTimeMillis)
            if (inThisChat > 0) return yield* refuse(inThisChat)
            const inAllChats = yield* allChats.countMessage(userId)
            if (inAllChats > 0) return yield* refuse(inAllChats)
            // The chat can have ended while the other chats were asked.
            const { id: chat, now } = yield* chatFor(userId)
            const addMessage = sql`INSERT INTO messages (id, sender, nth, text, sent_at)
              SELECT ${id}, ${userId}, COALESCE(MAX(nth), 0) + 1, ${text}, ${now}
              FROM messages WHERE sender = ${userId}`
            if (file === undefined) return yield* addMessage
            // The file first, so that no message is without one.
            yield* files.put(chat, id, "photo" in file ? file.photo.jpeg : file.clip.bytes)
            yield* sql.withTransaction(
              Effect.gen(function* () {
                yield* "photo" in file ? storePhoto(file.photo) : storeClip(file.clip)
                yield* storeBlur("photo" in file ? file.photo : file.clip)
                yield* storeReview("photo" in file ? file.photo : file.clip)
                yield* addMessage
              }),
            )
          },
          Effect.catchTag(["SqlError", "SchemaError"], Effect.die),
        )

        /** Also for a repeat, because the phone only repeats when it did not hear back. */
        const announceMessage = Effect.fnUntraced(function* (chat: ChatId, id: MessageId) {
          const rows = yield* sql`
            SELECT ${messageColumns} FROM messages ${withFiles}
            WHERE messages.id = ${id}`.pipe(Effect.flatMap(decodeMessages), Effect.orDie)
          for (const row of rows) {
            yield* host.broadcast({ _tag: "MessageAdded", message: toMessage(chat, row) })
          }
        })

        /** After the other person added something, whoever sent the note can write again. */
        const noteAnswered = Effect.fnUntraced(function* (chat: ChatRow) {
          if (waitsFor(chat) === null) return
          yield* sql`UPDATE note SET answered = 1`.pipe(Effect.orDie)
          yield* announce({ ...chat, answered: true })
        })

        const send = Effect.fn("ChatRoom.send")(function* (
          userId: UserId,
          command: Extract<ChatCommand, { _tag: "Send" }>,
        ) {
          const chat = yield* chatFor(userId)
          const goodbye = goodbyeIn(chat)
          if (goodbye !== undefined) return yield* host.broadcast(goodbye, userId)
          // The phone keeps the message and sends it again when the chat goes on.
          if (!canAdd(chat, userId)) return yield* announce(chat)
          yield* store(userId, command.id, command.text)
          yield* noteAnswered(chat)
          yield* announceMessage(chat.id, command.id)
        })

        const addFile = Effect.fn("ChatRoom.addFile")(function* (userId: UserId, file: NewFile) {
          const { id } = "photo" in file ? file.photo : file.clip
          const chat = yield* chatFor(userId)
          if (goodbyeIn(chat) !== undefined) return yield* new ChatNotFound()
          if (!canAdd(chat, userId)) return yield* new ChatPaused()
          yield* checkFilesToday(userId, file)
          yield* store(userId, id, "", file)
          yield* noteAnswered(chat)
          yield* announceMessage(chat.id, id)
        })

        const setWords = Effect.fn("ChatRoom.setWords")(function* (
          userId: UserId,
          { id, words }: Extract<ChatCommand, { _tag: "Words" }>,
        ) {
          const chat = yield* chatFor(userId)
          const changed = yield* sql`
            UPDATE clips SET words = ${words} WHERE id = ${id} AND kind = 'voice' AND words IS NULL
              AND id IN (SELECT id FROM messages WHERE sender = ${userId})
            RETURNING id`.pipe(Effect.orDie)
          if (changed.length > 0) yield* announceMessage(chat.id, id)
        })

        const setBlur = Effect.fn("ChatRoom.setBlur")(function* (
          userId: UserId,
          { id, blur }: Extract<ChatCommand, { _tag: "Blur" }>,
        ) {
          const chat = yield* chatFor(userId)
          const added = yield* sql`
            INSERT INTO blurs (id, blur) SELECT id, ${blur} FROM messages
            WHERE id = ${id} AND sender = ${userId} AND id IN (
              SELECT id FROM photos WHERE state <> 'refused'
              UNION ALL SELECT id FROM clips WHERE state <> 'refused' AND kind = 'circle')
            ON CONFLICT DO NOTHING RETURNING id`.pipe(Effect.orDie)
          if (added.length > 0) yield* announceMessage(chat.id, id)
        })

        /** Files are only there for as long as the chat is. */
        const whileOpen = <A>(find: (chat: ChatId) => Effect.Effect<A | null>) =>
          Effect.gen(function* () {
            const chat = Option.getOrUndefined(yield* stored)
            const now = yield* Clock.currentTimeMillis
            if (chat === undefined || (chat.ends_at !== null && chat.ends_at <= now)) return null
            return yield* find(chat.id)
          })

        /** On a row of `photos` or `clips`: whether this key opens it now. */
        const opensWith = (id: MessageId, key: string) =>
          sql`id = ${id} AND ((state IN ('shown', 'blurred') AND key = ${key})
            OR (state = 'checking' AND EXISTS (SELECT 1 FROM reviews
              WHERE reviews.id = ${id} AND review_key = ${key})))`

        const findClip = (id: MessageId, key: string) =>
          whileOpen(() =>
            sql`SELECT length, kind FROM clips WHERE ${opensWith(id, key)}`.pipe(
              Effect.flatMap(decodeLengths),
              Effect.map(([clip]) => clip ?? null),
              Effect.orDie,
            ),
          )
        const fileIn = (table: "photos" | "clips", id: MessageId, key: string, part?: Part) =>
          whileOpen((chat) =>
            sql`SELECT 1 FROM ${sql(table)} WHERE ${opensWith(id, key)}`.pipe(
              Effect.orDie,
              Effect.flatMap((found) =>
                found.length > 0 ? files.get(chat, id, part) : Effect.succeed(null),
              ),
            ),
          )
        const clipPart = (id: MessageId, key: string, part: number) =>
          fileIn("clips", id, key, { at: part, size: CLIP_PART })
        const openPhoto = (id: MessageId, key: string) => fileIn("photos", id, key)

        const decideFile = Effect.fn("ChatRoom.decideFile")(function* (
          id: MessageId,
          state: DecidedState,
        ) {
          const chat = Option.getOrUndefined(yield* stored)
          if (chat === undefined) return
          const waiting = yield* sql`SELECT 1 FROM reviews WHERE id = ${id}`.pipe(Effect.orDie)
          if (waiting.length === 0) return
          // The file first. The message stays, so that its sender sees what happened.
          if (state === "refused") yield* files.remove(chat.id, id)
          yield* sql
            .withTransaction(
              Effect.gen(function* () {
                if (state === "refused") {
                  yield* sql`DELETE FROM blurs WHERE id = ${id}`
                }
                yield* sql`UPDATE photos SET state = ${state} WHERE id = ${id}`
                yield* sql`UPDATE clips SET state = ${state} WHERE id = ${id}`
                yield* sql`DELETE FROM reviews WHERE id = ${id}`
              }),
            )
            .pipe(Effect.orDie)
          yield* announceMessage(chat.id, id)
        })

        const setKeep = Effect.fn("ChatRoom.setKeep")(function* (userId: UserId, keep: boolean) {
          const chat = yield* chatFor(userId)
          const goodbye = goodbyeIn(chat)
          if (goodbye !== undefined) return yield* host.broadcast(goodbye, userId)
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
        })

        const read = Effect.fn("ChatRoom.read")(function* (userId: UserId, seq: number) {
          const chat = yield* chatFor(userId)
          const goodbye = goodbyeIn(chat)
          if (goodbye !== undefined) return yield* host.broadcast(goodbye, userId)
          yield* noteReceipt(chat, userId, "reads", seq)
          yield* dates.markSeen(userId).pipe(Effect.orDie)
        })

        /** The alarm for whatever comes first: the end of the chat or a moment of its date. */
        const setNextAlarm = Effect.gen(function* () {
          const chat = Option.getOrUndefined(yield* stored)
          if (chat === undefined) return
          const now = yield* Clock.currentTimeMillis
          const date = yield* dates.current
          const toCopy = yield* sql`SELECT 1 FROM to_copy LIMIT 1`
          const moments = [
            chat.ends_at,
            chat.quiet_until,
            date === null ? null : dates.nextMoment(date, now),
            yield* dates.nextReminder,
            toCopy.length > 0 ? now : null,
          ]
          const next = moments.filter((at) => at !== null)
          if (next.length > 0) yield* host.setAlarm(Math.min(...next))
        }).pipe(Effect.orDie)

        type DateCommand = Extract<
          ChatCommand,
          {
            _tag:
              | "AskForDate"
              | "AnswerDate"
              | "CancelDate"
              | "ConfirmDate"
              | "ImHere"
              | "TheyDidNotCome"
              | "SayHowItWent"
          }
        >

        const aboutDate = Effect.fn("ChatRoom.aboutDate")(function* (
          userId: UserId,
          command: DateCommand,
        ) {
          const chat = yield* chatFor(userId)
          const { now } = chat
          const other = chat.people.find(({ id }) => id !== userId)
          const sayMissed = (id: DateId) =>
            other === undefined
              ? Effect.void
              : dates.sayMissed(userId, other.id, id, { now, leftAt: chat.left_at })
          if (goodbyeIn(chat) !== undefined) {
            if (command._tag === "TheyDidNotCome") {
              yield* sql.withTransaction(sayMissed(command.id)).pipe(Effect.orDie)
            }
            const goodbye = yield* goodbyeTo(chat, userId)
            if (goodbye !== undefined) yield* host.broadcast(goodbye, userId)
            return
          }
          // Nobody should have to miss a date because one of them can't write. A new one waits.
          const goesOn = chat.quiet_until !== null && command._tag !== "AskForDate"
          // Whoever sent a note has to wait with this too.
          if (!canAdd({ ...chat, paused: chat.paused && !goesOn }, userId)) {
            return yield* announce(chat)
          }
          const isNew =
            command._tag === "AskForDate" || (command._tag === "AnswerDate" && command.yes)
          if (isNew) {
            // This chat may not have heard yet what happened in another one.
            yield* learnNoDates(chat)
            if ((yield* Effect.orDie(noDates)).some(({ until }) => until > now)) {
              if (command._tag === "AskForDate") {
                // The status says more, but apps from before it know only these reasons.
                yield* host.broadcast(
                  { _tag: "DateRefused", id: command.id, reason: "taken" },
                  userId,
                )
              }
              return yield* announce(chat)
            }
          }
          /**
           * A chat that both keep has no end, whatever happens to a date. While the time stands
           * still, it is what they get back later.
           */
          const endAt = (at: number) =>
            chat.stopped_at === null
              ? sql`UPDATE chat SET ends_at = ${at} WHERE ends_at IS NOT NULL`
              : sql`UPDATE stop SET would_end_at = ${chat.stopped_at + at - now}`

          const work = Effect.gen(function* () {
            switch (command._tag) {
              case "AskForDate":
                return yield* dates.ask(userId, command, now)
              case "AnswerDate": {
                const end = yield* dates.answer(userId, command, now)
                if (end !== undefined) yield* endAt(end)
                break
              }
              case "CancelDate":
                if (other !== undefined && command.id === (yield* dates.current)?.date.id) {
                  yield* dates.callOff([other.id], now)
                  yield* dates.noteLateCancel(userId, other.id, command, now)
                }
                // Enough time for another day, also when the first 24 hours are long over.
                if (yield* dates.cancel(userId, command.id, now)) yield* endAt(now + LIFETIME_MS)
                break
              case "ConfirmDate":
                yield* dates.confirm(userId, command.id, now)
                break
              case "ImHere":
                yield* dates.arrive(userId, command.id, now)
                break
              case "TheyDidNotCome":
                yield* sayMissed(command.id)
                break
              case "SayHowItWent":
                if (yield* dates.sayHowItWent(userId, command, now)) {
                  for (const { id } of chat.people) {
                    yield* sql`INSERT INTO keeps (person) VALUES (${id}) ON CONFLICT DO NOTHING`
                  }
                  yield* sql`UPDATE chat SET ends_at = NULL`
                }
                break
            }
            return null
          })
          const refusal = yield* sql
            .withTransaction(Effect.tap(work, () => dates.tidy(now)))
            .pipe(Effect.orDie)
          if (refusal !== null) {
            yield* host.broadcast({ _tag: "DateRefused", id: command.id, reason: refusal }, userId)
          } else if (command._tag === "AskForDate") yield* noteAnswered(chat)
          yield* setNextAlarm
          // Also when nothing changed, because then the phone knows something old.
          const after = yield* chatFor(userId)
          if (command._tag !== "SayHowItWent" && command._tag !== "TheyDidNotCome") {
            return yield* announce(after)
          }
          const stored = yield* dates.current.pipe(Effect.orDie)
          const outcome = stored?.outcomeOf(userId) ?? null
          if (outcome !== null) {
            yield* host.broadcast({ _tag: "OutcomeSaved", id: command.id, outcome }, userId)
          }
          // The other one must not even notice that there was an answer.
          yield* announce(after, stored?.date.bothLiked ? undefined : userId)
        })

        const pickBadges = Effect.fn("ChatRoom.pickBadges")(function* (
          userId: UserId,
          command: Extract<ChatCommand, { _tag: "PickBadges" }>,
        ) {
          const chat = yield* chatFor(userId)
          const peer = chat.people.find((person) => person.id !== userId)
          if (chat.paused || chat.left_by !== null || peer === undefined) return
          if (!(yield* dates.mayPick(userId, command.id).pipe(Effect.orDie))) return
          // Storing them twice does nothing, so it is safe when this stops in between.
          yield* badges.pick(userId, peer.id, command.badges)
          yield* dates.hasPicked(userId, command.id).pipe(Effect.orDie)
        })

        /** What a copy needs of the messages. Longer ago than a copy stays, nothing is copied. */
        const forCopy = (endedAt: number) => sql`
          SELECT seq, messages.id AS id, sender, text, sent_at,
            CASE WHEN photos.id IS NOT NULL THEN 'photo' ELSE COALESCE(clips.kind, 'text') END
              AS what,
            COALESCE(photos.state, clips.state, '') IN ('shown', 'blurred') AS has_file,
            seconds, words
          FROM messages LEFT JOIN photos ON photos.id = messages.id
            LEFT JOIN clips ON clips.id = messages.id
          WHERE sent_at > ${endedAt - Duration.toMillis(COPIES_STAY)}`

        /** The files that have to stay until they are copied. */
        const filesForCopy = Effect.fnUntraced(function* (endedAt: number) {
          if (!copies.isOn) return new Set<MessageId>()
          const rows = yield* sql`SELECT id FROM (${forCopy(endedAt)}) WHERE has_file`.pipe(
            Effect.flatMap(decodeIds),
          )
          return new Set(rows.map(({ id }) => id))
        }, Effect.orDie)

        /** Notes what `copySome` has to copy. A chat ends only once, so again it does nothing. */
        const setAside = Effect.fnUntraced(function* (endedAt: number) {
          if (!copies.isOn) return
          const before = yield* sql`SELECT 1 FROM ended`
          const said = yield* sql`SELECT 1 FROM messages LIMIT 1`
          const asked = yield* dates.asked
          if (before.length > 0 || (said.length === 0 && asked.length === 0)) return
          yield* sql`INSERT INTO ended (one, ended_at, dates)
            VALUES (1, ${endedAt}, ${JSON.stringify(asked)})`
          yield* sql`INSERT INTO to_copy
            (seq, id, sender, text, sent_at, what, has_file, seconds, words) ${forCopy(endedAt)}`
        })

        /**
         * Copies the next part of what was set aside. True when nothing is left. It can stop at any
         * point: the next time writes the same files again.
         */
        const copySome = Effect.fn("ChatRoom.copySome")(
          function* (chat: Pick<ChatRow, "id" | "people">) {
            const [ended] = yield* sql`SELECT ended_at, dates FROM ended`.pipe(
              Effect.flatMap(decodeEnded),
            )
            if (ended === undefined) return true
            const { id, people } = chat
            const folder = yield* copies.begin({
              id,
              people,
              endedAt: ended.ended_at,
              dates: ended.dates,
            })
            const rows = yield* sql`
            SELECT id, seq, sender AS "from", text, sent_at AS "sentAt", what,
              has_file AS "hasFile", seconds, words
            FROM to_copy ORDER BY seq LIMIT ${COPIED_AT_ONCE.messages}`.pipe(
              Effect.flatMap(decodeToCopy),
            )
            const lastFile = rows.filter(({ hasFile }) => hasFile)[COPIED_AT_ONCE.files - 1]
            const part = lastFile ? rows.slice(0, rows.indexOf(lastFile) + 1) : rows
            const withFile = part.filter(({ hasFile }) => hasFile)
            if (folder !== null) {
              for (const message of withFile) {
                const bytes = yield* files.get(id, message.id)
                // Gone when this stopped halfway before. Then the copy is there already.
                if (bytes !== null) yield* copies.putFile(folder, message.id, new Uint8Array(bytes))
              }
              yield* copies.putMessages(folder, part)
            }
            for (const message of withFile) yield* files.remove(id, message.id)
            const last = part.at(-1)
            if (last !== undefined) yield* sql`DELETE FROM to_copy WHERE seq <= ${last.seq}`
            if (part.length < rows.length || rows.length === COPIED_AT_ONCE.messages) return false
            // The row stays until everything is wiped, so that nothing is set aside again.
            return true
          },
          copyingInTurn.withPermit,
          Effect.orDie,
        )

        /**
         * Deletes what was said and leaves only the line. It stays as long as a new
         * chat, also when this one was about to end or had no end.
         */
        const sayGoodbye = Effect.fn("ChatRoom.sayGoodbye")(function* (
          userId: UserId,
          command: Extract<ChatCommand, { _tag: "Goodbye" }>,
        ) {
          const { line } = command
          const chat = yield* chatFor(userId)
          // Both left at the same moment. This one learns it from the other's line.
          const goodbye = goodbyeIn(chat)
          if (goodbye !== undefined) return yield* host.broadcast(goodbye, userId)
          const endsAt = chat.now + LIFETIME_MS
          yield* host.setAlarm(endsAt)
          yield* files.removeAll(chat.id, yield* filesForCopy(chat.now))
          yield* sql
            .withTransaction(
              Effect.gen(function* () {
                yield* sql`INSERT INTO goodbye (left_by, line, left_at)
                  VALUES (${userId}, ${line}, ${chat.now})`
                yield* setAside(chat.now)
                yield* sql`DELETE FROM messages`
                yield* sql`DELETE FROM photos`
                yield* sql`DELETE FROM clips`
                yield* sql`DELETE FROM blurs`
                yield* sql`DELETE FROM reviews`
                yield* sql`DELETE FROM keeps`
                yield* sql`DELETE FROM reads`
                yield* sql`DELETE FROM arrivals`
                yield* dates.callOff(
                  chat.people.map(({ id }) => id).filter((id) => id !== userId),
                  chat.now,
                )
                for (const { id } of chat.people) {
                  if (id !== userId) yield* dates.noteLateCancel(userId, id, command, chat.now)
                }
                // Whoever waits for them right now can still say that they didn't come.
                const date = (yield* dates.current)?.date ?? null
                const isLeft = chat.people.some(
                  ({ id }) => leftWaiting(date, id, chat.now) !== null,
                )
                if (!isLeft || date?.waiting?.by === userId) yield* dates.forget
                yield* sql`UPDATE chat SET ends_at = ${endsAt}`
              }),
            )
            .pipe(Effect.orDie)
          for (const { id } of chat.people) {
            const left = yield* goodbyeTo({ ...chat, left_by: userId, line, left_at: chat.now }, id)
            if (id !== userId && left !== undefined) yield* host.broadcast(left, id)
          }
          yield* host.disconnect(userId)
          // The copy doesn't have to wait until the line is gone.
          yield* setNextAlarm
        })

        /** Once the line was read, the rest goes too. */
        const forgetGoodbye = Effect.fn("ChatRoom.forgetGoodbye")(function* (userId: UserId) {
          const chat = yield* chatFor(userId)
          if (goodbyeIn(chat) === undefined) return
          yield* endNow
        })

        /** What someone's inbox should say about this chat. Null after they left it. */
        const newsFor = Effect.fnUntraced(function* (
          chat: ChatRow,
          date: StoredDate | null,
          userId: UserId,
        ) {
          if (chat.left_by === userId) return null
          const [last] = yield* sql`
            SELECT sender, sent_at FROM messages ORDER BY seq DESC LIMIT 1`.pipe(
            Effect.flatMap(decodeLast),
          )
          const [count] = yield* sql`
            SELECT EXISTS (SELECT 1 FROM reads WHERE person = ${userId}) AS opened,
              COUNT(*) AS unread FROM messages WHERE sender <> ${userId}
                AND seq > COALESCE((SELECT seq FROM reads WHERE person = ${userId}), 0)`.pipe(
            Effect.flatMap(decodeUnread),
          )
          const saidGoodbye = chat.left_by !== null
          const endsAt = chat.stopped_at === null ? chat.ends_at : chat.would_end_at
          const openedAt = endsAt === null ? 0 : endsAt - LIFETIME_MS
          const now = yield* Clock.currentTimeMillis
          return {
            id: chat.id,
            unread: (count?.unread ?? 0) + (date?.isNewFor(userId) ? 1 : 0),
            newest: yield* newestFor(userId, null),
            isNew: !saidGoodbye && count?.opened === false,
            yourTurn: !chat.paused && last !== undefined && last.sender !== userId,
            silence: chat.paused ? "paused" : canAdd(chat, userId) ? null : "waiting",
            saidGoodbye,
            date:
              date === null || (chat.paused && chat.quiet_until === null)
                ? null
                : dates.newsFor(date, userId, now),
            changedAt:
              chat.left_at ?? (Math.max(last?.sent_at ?? 0, date?.changedAt ?? 0) || openedAt),
            endsAt: chat.ends_at,
          } satisfies ChatNews
        })

        const tellIfNew = Effect.fnUntraced(function* (
          who: string,
          news: unknown,
          tell: (number: number) => Effect.Effect<void>,
        ) {
          const json = JSON.stringify(news)
          const [told] = yield* sql`SELECT news, number FROM told WHERE who = ${who}`.pipe(
            Effect.flatMap(decodeTold),
          )
          if (told?.news === json) return
          // The number goes up before anything is sent. A message that arrives late
          // can then never replace a newer one.
          const number = (told?.number ?? 0) + 1
          yield* sql`INSERT INTO told (who, news, number) VALUES (${who}, '', ${number})
            ON CONFLICT (who) DO UPDATE SET news = '', number = ${number}`
          yield* tell(number)
          yield* sql`UPDATE told SET news = ${json} WHERE who = ${who}`
        })

        const askModerators = Effect.fnUntraced(function* (chat: ChatId) {
          const reviews = yield* sql`SELECT id, review_key FROM reviews WHERE asked = 0`.pipe(
            Effect.flatMap(decodeReviews),
          )
          for (const { id, review_key: key } of reviews) {
            const rows = yield* sql`
              SELECT ${messageColumns} FROM messages ${withFiles} WHERE messages.id = ${id}`.pipe(
              Effect.flatMap(decodeMessages),
            )
            for (const row of rows) {
              const clip = row.clip && { ...row.clip, key }
              yield* directory.askModerator(
                chat,
                toCopy(chat, { ...row, clip, key: row.key && key }),
              )
            }
            yield* sql`UPDATE reviews SET asked = 1 WHERE id = ${id}`
          }
        })

        const tellPhones = Effect.fnUntraced(function* (chat: ChatRow) {
          for (const { person, kind, startsAt } of yield* dates.forPhones) {
            const other = chat.people.find(({ id }) => id !== person)
            if (other !== undefined) {
              yield* phones.tellOfDate(person, chat.id, { kind, startsAt, other: other.id })
            }
            yield* dates.phoneKnows(person)
          }
        })

        const tellEveryone = Effect.gen(function* () {
          const chat = Option.getOrUndefined(yield* stored)
          if (chat === undefined) return
          yield* askModerators(chat.id)
          const { left_by: leftBy, ends_at: endsAt } = chat
          if (leftBy !== null && endsAt !== null) {
            yield* tellIfNew(CHAT_LIST, "left", () => directory.leave(chat.id, leftBy, endsAt))
          } else if (endsAt === null) {
            yield* tellIfNew(CHAT_LIST, "kept", () => directory.keep(chat.id))
          } else if (chat.would_end_at !== null || (yield* dates.any)) {
            yield* tellIfNew(CHAT_LIST, `until ${endsAt}`, () => directory.setEnd(chat.id, endsAt))
          }
          if (chat.answered) {
            yield* tellIfNew(CHAT_LIST_ANSWER, true, () => directory.answer(chat.id))
          }
          for (const cancel of yield* dates.lateCancels) {
            const begins = yield* lateCancels.note(cancel)
            yield* dates.forgetLateCancel(cancel.date)
            if (begins && leftBy === null && (yield* learnNoDates(chat))) yield* announce(chat)
          }
          const missed = yield* dates.missed
          if (missed !== undefined) {
            const { cameAfterAll, ...said } = missed
            yield* tellIfNew(MISSED, missed, () =>
              cameAfterAll ? missedDates.takeBack(said.date) : missedDates.note(said),
            )
            // Who, when and where stands in both.
            if (yield* dates.forgetMissed(yield* Clock.currentTimeMillis)) {
              yield* sql`DELETE FROM told WHERE who = ${MISSED}`
            }
          }
          // After a goodbye it is only there for whoever waited, on the screen with the line.
          const date = leftBy === null ? yield* dates.current : null
          const forPhones = yield* dates.forPhones
          for (const { id } of chat.people) {
            const news = yield* newsFor(chat, date, id)
            // Their phone says more about that than that something is new.
            const quietly = forPhones.some((its) => its.person === id && its.kind === "cancelled")
            yield* tellIfNew(id, news, (number) =>
              news === null ? inboxes.remove(id, chat.id) : inboxes.tell(id, news, number, quietly),
            )
          }
          yield* tellPhones(chat)
          yield* noteGood(chat, date)
          yield* sendNotes
        }).pipe(tellingInTurn.withPermit)

        /** The change itself is already made, so a failure only sets the alarm for another try. */
        const tellAll: Effect.Effect<void> = tellEveryone.pipe(
          Effect.catchCause((cause) =>
            Effect.gen(function* () {
              yield* Effect.logError("The chat list or an inbox was not told", cause)
              const chat = Option.getOrUndefined(yield* stored)
              if (chat === undefined) return
              const again = (yield* Clock.currentTimeMillis) + Duration.toMillis(RETRY_AFTER)
              yield* host.setAlarm(Math.min(again, chat.ends_at ?? again))
            }),
          ),
        )

        const onAlarm: Effect.Effect<void> = Effect.gen(function* () {
          const chat = Option.getOrUndefined(yield* stored)
          if (chat === undefined) return
          const now = yield* Clock.currentTimeMillis
          if (chat.ends_at === null || chat.ends_at > now) {
            // The one who couldn't write can again.
            if (chat.quiet_until !== null && chat.quiet_until <= now) yield* lookAgain
            // After a goodbye.
            yield* copySome(chat)
            const canAnswer = !chat.paused || chat.quiet_until !== null
            const people = chat.people.map(({ id }) => id)
            yield* sql.withTransaction(dates.remind(people, canAnswer, now))
            yield* dates.tidy(now)
            // Back to what comes next first. Telling them sets an earlier alarm if it fails.
            yield* setNextAlarm
            return yield* tellAll
          }
          yield* tellingInTurn.withPermit(tellPhones(chat))
          yield* noteWhoAnswered(chat, chat.ends_at)
          yield* sql.withTransaction(setAside(chat.ends_at))
          if (!(yield* copySome(chat))) return yield* host.setAlarm(now)
          // Nothing about it may still be on its way to an inbox when it is taken out there.
          yield* tellingInTurn.withPermit(
            Effect.gen(function* () {
              yield* host.disconnect()
              yield* files.removeAll(chat.id)
              yield* sendNotes
              yield* directory.remove(chat.id)
              for (const { id } of chat.people) yield* inboxes.remove(id, chat.id)
              yield* host.wipe
            }),
          )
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
            const work = () => {
              switch (command._tag) {
                case "Send":
                  return send(userId, command)
                case "Words":
                  return setWords(userId, command)
                case "Blur":
                  return setBlur(userId, command)
                case "Keep":
                  return setKeep(userId, command.keep)
                case "Read":
                  return read(userId, command.seq)
                case "Goodbye":
                  return sayGoodbye(userId, command)
                case "GoodbyeSeen":
                  return forgetGoodbye(userId)
                case "PickBadges":
                  return pickBadges(userId, command)
                default:
                  return aboutDate(userId, command)
              }
            }
            yield* oneAtATime.withPermit(Effect.suspend(work))
            yield* tellAll
          }),
          older: Effect.fn("ChatRoom.older")(function* (userId, before) {
            const { id } = yield* chatFor(userId)
            return { _tag: "OlderMessages", before, ...(yield* pageBefore(id, before)) }
          }),
          arrived: (userId, seq) => oneAtATime.withPermit(arrived(userId, seq)),
          addPhoto: (userId, photo) =>
            Effect.andThen(oneAtATime.withPermit(addFile(userId, { photo })), tellAll),
          addClip: (userId, clip) =>
            Effect.andThen(oneAtATime.withPermit(addFile(userId, { clip })), tellAll),
          findClip,
          clipPart,
          openPhoto,
          decideFile: (id, state) => oneAtATime.withPermit(decideFile(id, state)),
          lookAgain,
          end: Effect.gen(function* () {
            if (Option.isSome(yield* stored)) yield* endNow
          }).pipe(oneAtATime.withPermit, Effect.withSpan("ChatRoom.end")),
          copyFor,
          onAlarm: Effect.gen(function* () {
            const endsAt = Option.getOrUndefined(yield* stored)?.ends_at ?? null
            const isOver = endsAt !== null && endsAt <= (yield* Clock.currentTimeMillis)
            // Not while a file is on its way to R2, or it would arrive after the others are deleted.
            yield* isOver ? oneAtATime.withPermit(onAlarm) : onAlarm
          }),
        })
      }),
    )
}
