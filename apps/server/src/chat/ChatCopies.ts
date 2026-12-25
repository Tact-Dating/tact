import { ChatId, MessageId, Person, UserId } from "@tact/api"
import { CopiedDate } from "@tact/api/moderation"
import { Clock, Context, Duration, Effect, Layer, Schema } from "effect"
import { SqlClient } from "effect/sql"
import { type More, runAll } from "../runAll.ts"
import type { CopyKey } from "./copyKeys.ts"
import { copyShelf } from "./copyShelf.ts"

/** So long after the end of a chat, its copy goes. People are told this number. */
export const COPIES_STAY = Duration.days(90)

/**
 * Sooner, once one of the two has withdrawn the consent and keeps the account. Whoever deletes the
 * account doesn't make the time shorter, or that would be a way to get rid of what a report needs.
 */
export const COPIES_STAY_WITHOUT_CONSENT = Duration.days(30)

/** The first version of the consent that says there are copies. Nobody has one without agreeing to it. */
export const COPIES_SINCE_CONSENT = 2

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

const decodeIds = Schema.decodeUnknownEffect(Schema.Array(Schema.Struct({ chat_id: ChatId })))

const aboutIn = (folder: string) => `${folder}about`
const messagesIn = (folder: string) => `${folder}messages/`
const fileIn = (folder: string, id: MessageId) => `${folder}files/${id}`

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
     * Null for chats that get none: those of the reviewers' demo account, and those that began
     * before both had agreed to it.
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
        const shelf = yield* copyShelf({ keys, table: "chat_copies", of: "chat_id", within: "" })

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

        return ChatCopies.of({
          isOn: shelf.isOn,

          begin: Effect.fn("ChatCopies.begin")(function* ({ id, ...about }) {
            const [a, b] = about.people
            const deleteAt = about.endedAt + Duration.toMillis(COPIES_STAY)
            const agreed = (who: UserId) => sql`EXISTS (SELECT 1 FROM consents
              WHERE user_id = ${who} AND about = 'matching' AND version >= ${COPIES_SINCE_CONSENT}
                AND given_at <= chats.created_at)`
            // The row first. Files without one would stay until that day has passed.
            yield* sql`
              INSERT INTO chat_copies (chat_id, person_a, person_b, folder, ended_at, delete_at)
              SELECT id, ${a.id}, ${b.id}, ${shelf.folderFor(id, deleteAt)}, ${about.endedAt},
                ${deleteAt}
              FROM chats WHERE id = ${id} AND ${agreed(a.id)} AND ${agreed(b.id)}
                AND NOT EXISTS (SELECT 1 FROM profiles
                  WHERE user_id IN (${a.id}, ${b.id}) AND demo = 1)
              ON CONFLICT (chat_id) DO NOTHING`
            const folder = yield* shelf.folderOf(id)
            if (folder === null) return null
            yield* shelf.putText(aboutIn(folder), yield* Schema.encodeEffect(AboutJson)(about))
            return folder
          }, Effect.orDie),

          putMessages: Effect.fn("ChatCopies.putMessages")(function* (folder, messages) {
            const [first] = messages
            if (first === undefined) return
            // Sorted by name, the parts are in order.
            const name = `${messagesIn(folder)}${`${first.seq}`.padStart(12, "0")}`
            yield* shelf.putText(name, yield* Schema.encodeEffect(MessagesJson)(messages))
          }, Effect.orDie),

          putFile: (folder, id, bytes) => shelf.put(fileIn(folder, id), bytes),

          between: (a, b) =>
            sql`
              SELECT chat_id FROM chat_copies
              WHERE (person_a = ${a} AND person_b = ${b}) OR (person_a = ${b} AND person_b = ${a})
              ORDER BY ended_at DESC`.pipe(
              Effect.flatMap(decodeIds),
              Effect.map((rows) => rows.map((row) => row.chat_id)),
              Effect.orDie,
            ),

          open: Effect.fn("ChatCopies.open")(function* (id, newest) {
            const folder = yield* shelf.folderOf(id)
            const about = folder && (yield* shelf.getText(aboutIn(folder)))
            if (!folder || !about) return null
            const messages: Array<KeptMessage> = []
            for (const name of (yield* shelf.list(messagesIn(folder))).toReversed()) {
              if (messages.length >= newest) break
              const part = yield* shelf.getText(name)
              if (part) messages.unshift(...(yield* Schema.decodeEffect(MessagesJson)(part)))
            }
            return { id, ...(yield* Schema.decodeEffect(AboutJson)(about)), messages }
          }, Effect.orDie),

          file: Effect.fn("ChatCopies.file")(function* (id, message) {
            const folder = yield* shelf.folderOf(id)
            return folder === null ? null : yield* shelf.get(fileIn(folder, message))
          }),

          hold: shelf.hold,
          release: shelf.release,

          // Also without a key, because what was kept has to go on time.
          cleanUp: runAll([Effect.andThen(shorten, shelf.removeOld), shelf.removeUnknown]).pipe(
            Effect.withSpan("ChatCopies.cleanUp"),
          ),
        })
      }),
    )
}
