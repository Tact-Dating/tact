import { ChatId, type MessageId, UserId } from "@tact/api"
import {
  type KeptChat,
  NoReport,
  NothingToDecide,
  type OpenedKeptChat,
  type WhyKeptChat,
} from "@tact/api/moderation"
import { Clock, Context, Duration, Effect, Layer, Schema } from "effect"
import { SqlClient, type Statement } from "effect/sql"
import { Logins } from "../accounts/Logins.ts"
import { Scrambler } from "../accounts/Scrambler.ts"
import { ChatCopies, type KeptMessage } from "../chat/ChatCopies.ts"
import { writeDownWith } from "./writeDown.ts"

/** As many as fit on the page. For a court, someone needs the whole copy anyway. */
const SHOWN_MESSAGES = 1000

/** So long do the files of an opened chat load. */
const FILES_LOAD = Duration.hours(1)

const isUserId = Schema.is(UserId)

const decodeKept = Schema.decodeUnknownEffect(
  Schema.Array(
    Schema.Struct({
      chat_id: ChatId,
      person_a: UserId,
      person_b: UserId,
      ended_at: Schema.Int,
      delete_at: Schema.Int,
      held_at: Schema.NullOr(Schema.Int),
      held_by: Schema.NullOr(Schema.String),
      held_because: Schema.NullOr(Schema.String),
      locked: Schema.BooleanFromBit,
    }),
  ),
)

/** What a moderator says before anything opens. */
interface Reason {
  readonly why: WhyKeptChat
  readonly because: string
}

/** One chat, and whom it is needed for. */
interface Which {
  readonly id: ChatId
  readonly about: UserId
}

type FileKind = Exclude<KeptMessage["what"], "text">

/** Copies of ended chats, for a report or a legal request. Every step is written down. */
export class KeptChats extends Context.Service<
  KeptChats,
  {
    /** By a phone number, an email address or an id. */
    readonly find: (
      by: string,
      search: Reason & { readonly who: string },
    ) => Effect.Effect<
      ReadonlyArray<{ readonly about: UserId; readonly chats: ReadonlyArray<KeptChat> }>,
      NoReport
    >
    readonly open: (
      by: string,
      which: Which & Reason,
    ) => Effect.Effect<OpenedKeptChat, NothingToDecide | NoReport>
    readonly hold: (
      by: string,
      which: Which & { readonly because: string },
    ) => Effect.Effect<void, NothingToDecide>
    readonly release: (
      by: string,
      which: Which & { readonly because: string },
    ) => Effect.Effect<void, NothingToDecide>
    readonly held: Effect.Effect<ReadonlyArray<KeptChat>>
    /** What a path of an opened chat leads to, or null when it is too old or made up. */
    readonly load: (
      id: ChatId,
      message: MessageId,
      kind: FileKind,
      query: URLSearchParams,
    ) => Effect.Effect<Uint8Array | null>
  }
>()("@tact/server/KeptChats") {
  static readonly layer = Layer.effect(
    KeptChats,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      const copies = yield* ChatCopies
      const logins = yield* Logins
      const { scramble } = yield* Scrambler
      const writeDown = writeDownWith(sql)

      const list = (which: Statement.Fragment) =>
        sql`
          SELECT chat_id, person_a, person_b, ended_at, delete_at, held_at, held_by, held_because,
            EXISTS (SELECT 1 FROM reports
              WHERE about_id IN (person_a, person_b) AND locked_at IS NOT NULL) AS locked
          FROM chat_copies WHERE ${which}`.pipe(
          Effect.flatMap(decodeKept),
          Effect.map((rows) =>
            rows.map(
              (row): KeptChat => ({
                id: row.chat_id,
                people: [row.person_a, row.person_b],
                endedAt: row.ended_at,
                deleteAt: row.delete_at,
                held:
                  row.held_at === null
                    ? null
                    : {
                        since: row.held_at,
                        by: row.held_by ?? "",
                        because: row.held_because ?? "",
                      },
                locked: row.locked,
              }),
            ),
          ),
          Effect.orDie,
        )

      /** Nobody looks at chats "for a report" that isn't there. */
      const checkReason = Effect.fnUntraced(function* (why: WhyKeptChat, about: UserId) {
        if (why !== "report") return
        const found = yield* sql`
          SELECT 1 FROM reports
          WHERE (about_id = ${about} OR from_id = ${about}) AND copies_deleted_at IS NULL
          LIMIT 1`.pipe(Effect.orDie)
        if (found.length === 0) return yield* new NoReport()
      })

      const unlocked = Effect.fnUntraced(function* ({ id, about }: Which) {
        const [chat] = yield* list(
          sql`chat_id = ${id} AND (person_a = ${about} OR person_b = ${about})`,
        )
        return chat === undefined || chat.locked ? yield* new NothingToDecide() : chat
      })

      /** The log says which of someone's chats it was. */
      const nameOf = (id: ChatId) => `Chat ${id.slice(-6)}`

      const keyOf = (id: ChatId, message: MessageId, kind: FileKind, until: string) =>
        scramble("keptChat", `${id}:${message}:${kind}:${until}`)

      const pathOf = Effect.fnUntraced(function* (id: ChatId, message: MessageId, kind: FileKind) {
        const until = String((yield* Clock.currentTimeMillis) + Duration.toMillis(FILES_LOAD))
        const key = yield* keyOf(id, message, kind, until)
        return `/kept-chats/${id}/${message}?${new URLSearchParams({ kind, until, key })}`
      })

      return KeptChats.of({
        find: Effect.fn("KeptChats.find")(function* (by, { who, why, because }) {
          const people = isUserId(who) ? [who] : yield* logins.peopleWith(who)
          for (const about of people) yield* checkReason(why, about)
          return yield* Effect.forEach(people, (about) =>
            Effect.gen(function* () {
              yield* writeDown(by, "searchedChats", about, `${why}: ${because}`)
              const chats = yield* list(
                sql`person_a = ${about} OR person_b = ${about} ORDER BY ended_at DESC`,
              )
              return { about, chats }
            }),
          )
        }),

        open: Effect.fn("KeptChats.open")(function* (by, { why, because, ...which }) {
          yield* checkReason(why, which.about)
          const { id } = yield* unlocked(which)
          // Before anything is read. Without the line in the log, nothing opens.
          yield* writeDown(by, "openedChat", which.about, `${why}: ${because}. ${nameOf(id)}`)
          const copy = yield* copies.open(id, SHOWN_MESSAGES + 1)
          if (copy === null) return yield* new NothingToDecide()
          return {
            people: copy.people,
            dates: copy.dates,
            hasOlder: copy.messages.length > SHOWN_MESSAGES,
            messages: yield* Effect.forEach(
              copy.messages.slice(-SHOWN_MESSAGES),
              Effect.fnUntraced(function* ({ seq: _, seconds: __, hasFile, ...message }) {
                const { what } = message
                const path =
                  what === "text" || !hasFile ? null : yield* pathOf(id, message.id, what)
                return { ...message, path }
              }),
            ),
          }
        }),

        hold: Effect.fn("KeptChats.hold")(function* (by, { because, ...which }) {
          const { id } = yield* unlocked(which)
          if (!(yield* copies.hold(id, by, because))) return yield* new NothingToDecide()
          yield* writeDown(by, "heldChat", which.about, `${because}. ${nameOf(id)}`)
        }),

        release: Effect.fn("KeptChats.release")(function* (by, { because, ...which }) {
          const { id } = yield* unlocked(which)
          yield* writeDown(by, "releasedChat", which.about, `${because}. ${nameOf(id)}`)
          if (!(yield* copies.release(id))) return yield* new NothingToDecide()
        }),

        held: list(sql`held_at IS NOT NULL ORDER BY held_at LIMIT 200`),

        load: Effect.fn("KeptChats.load")(function* (id, message, kind, query) {
          const until = query.get("until") ?? ""
          if (!(Number(until) > (yield* Clock.currentTimeMillis))) return null
          if ((yield* keyOf(id, message, kind, until)) !== query.get("key")) return null
          const [chat] = yield* list(sql`chat_id = ${id}`)
          return chat === undefined || chat.locked ? null : yield* copies.file(id, message)
        }),
      })
    }),
  )
}
