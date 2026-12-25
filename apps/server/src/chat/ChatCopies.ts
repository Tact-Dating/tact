import { ChatId, MessageId, Person, UserId } from "@tact/api"
import { CopiedDate } from "@tact/api/moderation"
import { Clock, Context, Duration, Effect, Layer, Schema } from "effect"
import { SqlClient } from "effect/sql"
import { type More, moreIf, runAll } from "../runAll.ts"
import { CopyFiles } from "./CopyFiles.ts"
import { type CopyKey, seal, unseal } from "./copyKeys.ts"

/** So long after the end of a chat, its copy goes. People are told this number. */
export const COPIES_STAY = Duration.days(90)

/**
 * Sooner, once one of the two has withdrawn the consent and keeps the account. Whoever deletes the
 * account doesn't make the time shorter, or that would be a way to get rid of what a report needs.
 */
export const COPIES_STAY_WITHOUT_CONSENT = Duration.days(30)

/** A message in a copy. Photos, voice messages and round videos are files with its id. */
export const KeptMessage = Schema.Struct({
  id: MessageId,
  seq: Schema.Int,
  from: UserId,
  text: Schema.String,
  sentAt: Schema.Int,
  what: Schema.Literals(["text", "photo", "voice", "circle"]),
  /** False for a text, and for a file that nobody but its sender ever saw. */
  hasFile: Schema.Boolean,
  seconds: Schema.NullOr(Schema.Int),
  /** What was said in a voice message, if the phone wrote it down. */
  words: Schema.NullOr(Schema.String),
})
export type KeptMessage = typeof KeptMessage.Type

const About = Schema.Struct({
  people: Schema.Tuple([Person, Person]),
  endedAt: Schema.Int,
  /** Never how they went. */
  dates: Schema.Array(CopiedDate),
})

export interface EndedChat extends Schema.Schema.Type<typeof About> {
  readonly id: ChatId
}

export interface OpenedCopy extends EndedChat {
  readonly messages: ReadonlyArray<KeptMessage>
}

const AboutJson = Schema.fromJsonString(About)
const MessagesJson = Schema.fromJsonString(Schema.Array(KeptMessage))

const decodeFolders = Schema.decodeUnknownEffect(
  Schema.Array(Schema.Struct({ chat_id: ChatId, folder: Schema.String })),
)

const aboutIn = (folder: string) => `${folder}about`
const messagesIn = (folder: string) => `${folder}messages/`
const fileIn = (folder: string, id: MessageId) => `${folder}files/${id}`

/** So many are deleted in an hour. The rest waits for the next one. */
const AT_ONCE = 200

/**
 * Locked copies of ended chats, so that a report can still be checked when the chat is gone.
 * Nobody can look through them: a copy opens for a report or a case, and whoever opens one has to
 * write that into `moderation_log`.
 */
export class ChatCopies extends Context.Service<
  ChatCopies,
  {
    /** False without a key. Then nothing is kept. */
    readonly isOn: boolean
    /**
     * Notes that this chat has a copy and says where its files go. Again, it changes nothing.
     * Null for chats that need none, which are those of the reviewers' demo account.
     */
    readonly begin: (chat: EndedChat) => Effect.Effect<string | null>
    readonly putMessages: (
      folder: string,
      messages: ReadonlyArray<KeptMessage>,
    ) => Effect.Effect<void>
    readonly putFile: (
      folder: string,
      id: MessageId,
      bytes: Uint8Array<ArrayBuffer>,
    ) => Effect.Effect<void>
    /** The ended chats of two people that there are copies of, the newest first. */
    readonly between: (a: UserId, b: UserId) => Effect.Effect<ReadonlyArray<ChatId>>
    /** At least so many of the newest messages, if there are, in the order they were sent. */
    readonly open: (id: ChatId, newest: number) => Effect.Effect<OpenedCopy | null>
    /** The file of a message in a copy. */
    readonly file: (id: ChatId, message: MessageId) => Effect.Effect<Uint8Array | null>
    /** Keeps a copy for as long as a case needs it. False when there is none. */
    readonly hold: (id: ChatId, by: string, because: string) => Effect.Effect<boolean>
    /** From then on its normal time counts again, also when that is over already. */
    readonly release: (id: ChatId) => Effect.Effect<boolean>
    readonly cleanUp: Effect.Effect<More>
  }
>()("@tact/server/ChatCopies") {
  static readonly layer = (keys: ReadonlyArray<CopyKey>) =>
    Layer.effect(
      ChatCopies,
      Effect.gen(function* () {
        const sql = yield* SqlClient.SqlClient
        const files = yield* CopyFiles
        const [newestKey] = keys

        const put = Effect.fnUntraced(function* (name: string, bytes: Uint8Array<ArrayBuffer>) {
          if (newestKey === undefined) return yield* Effect.die("There is no key for copies")
          yield* files.put(name, yield* seal(newestKey, name, bytes))
        })
        const putText = (name: string, text: string) => put(name, new TextEncoder().encode(text))
        const get = Effect.fnUntraced(function* (name: string) {
          const sealed = yield* files.get(name)
          return sealed && (yield* unseal(keys, name, sealed))
        })
        const getText = (name: string) =>
          Effect.map(get(name), (bytes) => bytes && new TextDecoder().decode(bytes))

        const folderOf = Effect.fnUntraced(function* (id: ChatId) {
          const [row] = yield* sql`
            SELECT chat_id, folder FROM chat_copies WHERE chat_id = ${id}`.pipe(
            Effect.flatMap(decodeFolders),
          )
          return row?.folder ?? null
        }, Effect.orDie)

        /** The time only ever gets shorter, also when they agree again. */
        const shorten = Effect.gen(function* () {
          const latest =
            (yield* Clock.currentTimeMillis) + Duration.toMillis(COPIES_STAY_WITHOUT_CONSENT)
          yield* sql`
            UPDATE chat_copies SET delete_at = ${latest}
            WHERE delete_at > ${latest} AND EXISTS (SELECT 1 FROM "user"
              WHERE "id" IN (person_a, person_b) AND NOT EXISTS (SELECT 1 FROM consents
                WHERE consents.user_id = "user"."id" AND about = 'matching'
                  AND withdrawn_at IS NULL))`
        })

        /** The files first, so that none is left without its row. */
        const removeOld = Effect.gen(function* () {
          const rows = yield* sql`
            SELECT chat_id, folder FROM chat_copies
            WHERE delete_at <= ${yield* Clock.currentTimeMillis} AND held_at IS NULL
            ORDER BY delete_at LIMIT ${AT_ONCE}`.pipe(Effect.flatMap(decodeFolders))
          yield* runAll(
            rows.map(({ chat_id: id, folder }) =>
              Effect.andThen(
                files.removeAll(folder),
                sql`DELETE FROM chat_copies WHERE chat_id = ${id} AND held_at IS NULL`,
              ),
            ),
            { concurrency: 5 },
          )
          return moreIf(rows.length === AT_ONCE)
        })

        /**
         * After the database went back in time, files can be there that it doesn't know. The day in
         * their name says when to look.
         */
        const removeUnknown = Effect.gen(function* () {
          const today = dayOf(yield* Clock.currentTimeMillis)
          const days = (yield* files.foldersIn("")).filter((day) => day < today)
          let isFull = false
          for (const day of days) {
            const known = yield* sql`
              SELECT chat_id, folder FROM chat_copies
              WHERE folder >= ${day} AND folder < ${`${day}~`}`.pipe(Effect.flatMap(decodeFolders))
            const isKnown = new Set(known.map(({ folder }) => folder))
            const unknown = (yield* files.foldersIn(day)).filter((folder) => !isKnown.has(folder))
            yield* runAll(unknown.slice(0, AT_ONCE).map(files.removeAll), { concurrency: 5 })
            isFull ||= unknown.length > AT_ONCE
          }
          return moreIf(isFull)
        })

        return ChatCopies.of({
          isOn: newestKey !== undefined,

          begin: Effect.fn("ChatCopies.begin")(function* ({ id, ...about }) {
            const [a, b] = about.people
            const demo = yield* sql`
              SELECT 1 FROM profiles WHERE user_id IN (${a.id}, ${b.id}) AND demo = 1`
            if (demo.length > 0) return null
            const deleteAt = about.endedAt + Duration.toMillis(COPIES_STAY)
            // The row first. Files without one would stay until that day has passed.
            yield* sql`
              INSERT INTO chat_copies (chat_id, person_a, person_b, folder, ended_at, delete_at)
              VALUES (${id}, ${a.id}, ${b.id}, ${`${dayOf(deleteAt)}${id}/`}, ${about.endedAt},
                ${deleteAt})
              ON CONFLICT (chat_id) DO NOTHING`
            const folder = yield* folderOf(id)
            if (folder === null) return yield* Effect.die("The copy was not noted")
            yield* putText(aboutIn(folder), yield* Schema.encodeEffect(AboutJson)(about))
            return folder
          }, Effect.orDie),

          putMessages: Effect.fn("ChatCopies.putMessages")(function* (folder, messages) {
            const [first] = messages
            if (first === undefined) return
            // Sorted by name, the parts are in order.
            const name = `${messagesIn(folder)}${`${first.seq}`.padStart(12, "0")}`
            yield* putText(name, yield* Schema.encodeEffect(MessagesJson)(messages))
          }, Effect.orDie),

          putFile: (folder, id, bytes) => put(fileIn(folder, id), bytes),

          between: (a, b) =>
            sql`
              SELECT chat_id, folder FROM chat_copies
              WHERE (person_a = ${a} AND person_b = ${b}) OR (person_a = ${b} AND person_b = ${a})
              ORDER BY ended_at DESC`.pipe(
              Effect.flatMap(decodeFolders),
              Effect.map((rows) => rows.map((row) => row.chat_id)),
              Effect.orDie,
            ),

          open: Effect.fn("ChatCopies.open")(function* (id, newest) {
            const folder = yield* folderOf(id)
            const about = folder && (yield* getText(aboutIn(folder)))
            if (!folder || !about) return null
            const messages: Array<KeptMessage> = []
            for (const name of (yield* files.list(messagesIn(folder))).toReversed()) {
              if (messages.length >= newest) break
              const part = yield* getText(name)
              if (part) messages.unshift(...(yield* Schema.decodeEffect(MessagesJson)(part)))
            }
            return { id, ...(yield* Schema.decodeEffect(AboutJson)(about)), messages }
          }, Effect.orDie),

          file: Effect.fn("ChatCopies.file")(function* (id, message) {
            const folder = yield* folderOf(id)
            return folder === null ? null : yield* get(fileIn(folder, message))
          }),

          hold: Effect.fn("ChatCopies.hold")(function* (id, by, because) {
            const now = yield* Clock.currentTimeMillis
            const held = yield* sql`
              UPDATE chat_copies SET held_at = ${now}, held_by = ${by}, held_because = ${because}
              WHERE chat_id = ${id} RETURNING chat_id`
            return held.length > 0
          }, Effect.orDie),

          release: (id) =>
            sql`
              UPDATE chat_copies SET held_at = NULL, held_by = NULL, held_because = NULL
              WHERE chat_id = ${id} RETURNING chat_id`.pipe(
              Effect.map((rows) => rows.length > 0),
              Effect.orDie,
            ),

          // Also without a key, because what was kept has to go on time.
          cleanUp: runAll([Effect.andThen(shorten, removeOld), removeUnknown]).pipe(
            Effect.withSpan("ChatCopies.cleanUp"),
          ),
        })
      }),
    )
}

/** The name of a day's folder, like "2027-03-25/". */
const dayOf = (at: number) => `${new Date(at).toISOString().slice(0, 10)}/`
