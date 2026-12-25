import { ChatId, type MessageId, PhoneNumber, type PhotoId, UserId } from "@tact/api"
import {
  type KeptChat,
  type KeptProfile,
  NoReport,
  NothingToDecide,
  type OpenedKeptChat,
  type OpenedKeptProfile,
  type WhyKept,
} from "@tact/api/moderation"
import { Clock, Context, Duration, Effect, Layer, Schema } from "effect"
import { SqlClient, type Statement } from "effect/sql"
import { Logins } from "../accounts/Logins.ts"
import { Scrambler } from "../accounts/Scrambler.ts"
import { ChatCopies, type KeptMessage } from "../chat/ChatCopies.ts"
import { ProfileCopies } from "../profiles/ProfileCopies.ts"
import { writeDownWith } from "./writeDown.ts"

/** As many as fit on the page. For a court, someone needs the whole copy anyway. */
const SHOWN_MESSAGES = 1000

/** So long do the files of an opened copy load. */
const FILES_LOAD = Duration.hours(1)

const isUserId = Schema.is(UserId)
const isPhone = Schema.is(PhoneNumber)

const KeptRow = Schema.Struct({
  delete_at: Schema.Int,
  held_at: Schema.NullOr(Schema.Int),
  held_by: Schema.NullOr(Schema.String),
  held_because: Schema.NullOr(Schema.String),
  locked: Schema.BooleanFromBit,
})
const decodeChats = Schema.decodeUnknownEffect(
  Schema.Array(
    Schema.Struct({
      ...KeptRow.fields,
      chat_id: ChatId,
      person_a: UserId,
      person_b: UserId,
      ended_at: Schema.Int,
    }),
  ),
)
const decodeProfiles = Schema.decodeUnknownEffect(
  Schema.Array(Schema.Struct({ ...KeptRow.fields, user_id: UserId })),
)

const keptOf = (row: typeof KeptRow.Type) => ({
  deleteAt: row.delete_at,
  held:
    row.held_at === null
      ? null
      : { since: row.held_at, by: row.held_by ?? "", because: row.held_because ?? "" },
  locked: row.locked,
})

/** What a moderator says before anything opens. */
interface Reason {
  readonly why: WhyKept
  readonly because: string
}

/** What to hold, and whom it is needed for. Without a chat it is the profile. */
interface Which {
  readonly chat: ChatId | null
  readonly about: UserId
  readonly because: string
}

interface Found {
  readonly about: UserId
  readonly chats: ReadonlyArray<KeptChat>
  readonly profile: KeptProfile | null
}

interface ChatFile {
  readonly in: ChatId
  readonly id: MessageId
  readonly kind: Exclude<KeptMessage["what"], "text">
}
interface ProfileFile {
  readonly in: UserId
  readonly id: PhotoId
  readonly kind: "photo" | "video"
}
export type KeptFile = ChatFile | ProfileFile

const isInProfile = (file: KeptFile): file is ProfileFile => isUserId(file.in)

/**
 * Copies of ended chats and of deleted profiles, for a report or a legal request. Every step is
 * written down.
 */
export class KeptCopies extends Context.Service<
  KeptCopies,
  {
    /** By a phone number, an email address or an id. */
    readonly find: (
      by: string,
      search: Reason & { readonly who: string },
    ) => Effect.Effect<ReadonlyArray<Found>, NoReport>
    readonly openChat: (
      by: string,
      which: Reason & { readonly id: ChatId; readonly about: UserId },
    ) => Effect.Effect<OpenedKeptChat, NothingToDecide | NoReport>
    readonly openProfile: (
      by: string,
      whose: Reason & { readonly about: UserId },
    ) => Effect.Effect<OpenedKeptProfile, NothingToDecide | NoReport>
    readonly hold: (by: string, which: Which) => Effect.Effect<void, NothingToDecide>
    readonly release: (by: string, which: Which) => Effect.Effect<void, NothingToDecide>
    readonly held: Effect.Effect<{
      readonly chats: ReadonlyArray<KeptChat>
      readonly profiles: ReadonlyArray<KeptProfile>
    }>
    /** The file that a path from here leads to, or null when it is too old or made up. */
    readonly load: (file: KeptFile, query: URLSearchParams) => Effect.Effect<Uint8Array | null>
  }
>()("@tact/server/KeptCopies") {
  static readonly layer = Layer.effect(
    KeptCopies,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      const chats = yield* ChatCopies
      const profiles = yield* ProfileCopies
      const logins = yield* Logins
      const { scramble } = yield* Scrambler
      const writeDown = writeDownWith(sql)

      const listChats = (which: Statement.Fragment) =>
        sql`
          SELECT chat_id, person_a, person_b, ended_at, delete_at, held_at, held_by, held_because,
            EXISTS (SELECT 1 FROM reports
              WHERE about_id IN (person_a, person_b) AND locked_at IS NOT NULL) AS locked
          FROM chat_copies WHERE ${which}`.pipe(
          Effect.flatMap(decodeChats),
          Effect.map((rows) =>
            rows.map(
              (row): KeptChat => ({
                id: row.chat_id,
                people: [row.person_a, row.person_b],
                endedAt: row.ended_at,
                ...keptOf(row),
              }),
            ),
          ),
          Effect.orDie,
        )
      const listProfiles = (which: Statement.Fragment) =>
        sql`
          SELECT user_id, delete_at, held_at, held_by, held_because,
            EXISTS (SELECT 1 FROM reports
              WHERE about_id = user_id AND locked_at IS NOT NULL) AS locked
          FROM profile_copies WHERE ${which}`.pipe(
          Effect.flatMap(decodeProfiles),
          Effect.map((rows) =>
            rows.map((row): KeptProfile => ({ about: row.user_id, ...keptOf(row) })),
          ),
          Effect.orDie,
        )

      /** Nobody looks at copies "for a report" that isn't there. */
      const checkReason = Effect.fnUntraced(function* (why: WhyKept, about: UserId) {
        if (why !== "report") return
        const found = yield* sql`
          SELECT 1 FROM reports
          WHERE (about_id = ${about} OR from_id = ${about}) AND copies_deleted_at IS NULL
          LIMIT 1`.pipe(Effect.orDie)
        if (found.length === 0) return yield* new NoReport()
      })

      /** Fails when there is no such copy, or it is locked for the authorities. */
      const checkOpens = Effect.fnUntraced(function* (chat: ChatId | null, about: UserId) {
        const [copy] =
          chat === null
            ? yield* listProfiles(sql`user_id = ${about}`)
            : yield* listChats(
                sql`chat_id = ${chat} AND (person_a = ${about} OR person_b = ${about})`,
              )
        if (copy === undefined || copy.locked) return yield* new NothingToDecide()
      })

      /** The log says which of someone's chats it was. */
      const nameOf = (id: ChatId) => `Chat ${id.slice(-6)}`

      const keyOf = (file: KeptFile, until: string) =>
        scramble("keptFile", `${file.in}:${file.id}:${file.kind}:${until}`)

      const pathOf = Effect.fnUntraced(function* (file: KeptFile) {
        const until = String((yield* Clock.currentTimeMillis) + Duration.toMillis(FILES_LOAD))
        const query = { kind: file.kind, until, key: yield* keyOf(file, until) }
        return `/kept/${file.in}/${file.id}?${new URLSearchParams(query)}`
      })

      /** Everyone whom this phone number, email address or id belongs to, or did. */
      const peopleWith = Effect.fnUntraced(function* (who: string) {
        if (isUserId(who)) return [who]
        const phone = who.replaceAll(/[\s()-]/g, "")
        const deleted = isPhone(phone) ? yield* profiles.withLogin("phone", phone) : []
        return [...new Set([...(yield* logins.peopleWith(who)), ...deleted])]
      })

      return KeptCopies.of({
        find: Effect.fn("KeptCopies.find")(function* (by, { who, why, because }) {
          const people = yield* peopleWith(who)
          for (const about of people) yield* checkReason(why, about)
          return yield* Effect.forEach(people, (about) =>
            Effect.gen(function* () {
              yield* writeDown(by, "searchedCopies", about, `${why}: ${because}`)
              const [profile = null] = yield* listProfiles(sql`user_id = ${about}`)
              const theirs = yield* listChats(
                sql`person_a = ${about} OR person_b = ${about} ORDER BY ended_at DESC`,
              )
              return { about, profile, chats: theirs }
            }),
          )
        }),

        openChat: Effect.fn("KeptCopies.openChat")(function* (by, { id, about, why, because }) {
          yield* checkReason(why, about)
          yield* checkOpens(id, about)
          // Before anything is read. Without the line in the log, nothing opens.
          yield* writeDown(by, "openedChat", about, `${why}: ${because}. ${nameOf(id)}`)
          const copy = yield* chats.open(id, SHOWN_MESSAGES + 1)
          if (copy === null) return yield* new NothingToDecide()
          return {
            people: copy.people,
            dates: copy.dates,
            hasOlder: copy.messages.length > SHOWN_MESSAGES,
            messages: yield* Effect.forEach(
              copy.messages.slice(-SHOWN_MESSAGES),
              Effect.fnUntraced(function* ({ seq: _, seconds: __, hasFile, ...message }) {
                const { what: kind } = message
                const path =
                  kind === "text" || !hasFile
                    ? null
                    : yield* pathOf({ in: id, id: message.id, kind })
                return { ...message, path }
              }),
            ),
          }
        }),

        openProfile: Effect.fn("KeptCopies.openProfile")(function* (by, { about, why, because }) {
          yield* checkReason(why, about)
          yield* checkOpens(null, about)
          yield* writeDown(by, "openedProfile", about, `${why}: ${because}`)
          const profile = yield* profiles.open(about)
          if (profile === null) return yield* new NothingToDecide()
          // One by one, so that a login never gets to the page.
          const { name, age, line, deletedAt } = profile
          const files = yield* Effect.forEach(profile.files, ({ id, length, captions }) => {
            const isVideo = length !== null
            const texts = captions.map(({ text }) => text)
            return Effect.map(
              pathOf({ in: about, id, kind: isVideo ? "video" : "photo" }),
              (path) => ({ id, isVideo, captions: texts, path }),
            )
          })
          return { name, age, line, deletedAt, files }
        }),

        hold: Effect.fn("KeptCopies.hold")(function* (by, { chat, about, because }) {
          yield* checkOpens(chat, about)
          if (chat === null) {
            yield* writeDown(by, "heldProfile", about, because)
            yield* profiles.hold(about, by, because)
          } else {
            yield* writeDown(by, "heldChat", about, `${because}. ${nameOf(chat)}`)
            yield* chats.hold(chat, by, because)
          }
        }),

        release: Effect.fn("KeptCopies.release")(function* (by, { chat, about, because }) {
          yield* checkOpens(chat, about)
          if (chat === null) {
            yield* writeDown(by, "releasedProfile", about, because)
            yield* profiles.release(about)
          } else {
            yield* writeDown(by, "releasedChat", about, `${because}. ${nameOf(chat)}`)
            yield* chats.release(chat)
          }
        }),

        held: Effect.all({
          chats: listChats(sql`held_at IS NOT NULL ORDER BY held_at LIMIT 200`),
          profiles: listProfiles(sql`held_at IS NOT NULL ORDER BY held_at LIMIT 200`),
        }),

        load: Effect.fn("KeptCopies.load")(function* (file, query) {
          const until = query.get("until") ?? ""
          if (!(Number(until) > (yield* Clock.currentTimeMillis))) return null
          if ((yield* keyOf(file, until)) !== query.get("key")) return null
          // It can have been locked while the page was still open.
          const [copy] = isInProfile(file)
            ? yield* listProfiles(sql`user_id = ${file.in}`)
            : yield* listChats(sql`chat_id = ${file.in}`)
          if (copy === undefined || copy.locked) return null
          return yield* isInProfile(file)
            ? profiles.file(file.in, file.id)
            : chats.file(file.in, file.id)
        }),
      })
    }),
  )
}
