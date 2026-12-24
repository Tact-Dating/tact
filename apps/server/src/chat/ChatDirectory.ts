import {
  type ChatCommand,
  ChatId,
  type ChatSummary,
  type MessageId,
  type Person,
  UserId,
} from "@tact/api"
import { Clock, Context, Effect, Layer, Schema } from "effect"
import { SqlClient } from "effect/sql"

export interface NewChat {
  readonly id: ChatId
  readonly people: readonly [Person, Person]
  /** In milliseconds. Only the chats of the demo account are shorter than others. */
  readonly lifetime?: number
  /** The first message, when someone opened the chat with a diamond. */
  readonly note?: { readonly id: MessageId; readonly from: UserId; readonly text: string }
}

export interface ListedChat extends ChatSummary {
  /** This person opened it with a note, and the other one has not answered yet. */
  readonly unanswered: boolean
}

/** What one of the two does, as if their phone had asked for it. */
export type ChatStep = readonly [person: UserId, command: ChatCommand]

const ChatRow = Schema.Struct({
  id: ChatId,
  person_a: UserId,
  name_a: Schema.String,
  person_b: UserId,
  name_b: Schema.String,
  ends_at: Schema.NullOr(Schema.Int),
  note_from: Schema.NullOr(UserId),
})

const decodeIds = Schema.decodeUnknownEffect(Schema.Array(Schema.Struct({ id: ChatId })))
const decodeAgreeing = Schema.decodeUnknownEffect(
  Schema.Array(Schema.Struct({ id: UserId, agrees: Schema.BooleanFromBit })),
)

/** Whether two people can chat. "gone" means that an account is deleted or one blocked the other. */
export type Standing = "open" | "paused" | "gone"

const decodeRows = Schema.decodeUnknownEffect(Schema.Array(ChatRow))

/** The list of chats in D1, so a person can find theirs. Holds no messages. */
export class ChatDirectory extends Context.Service<
  ChatDirectory,
  {
    readonly add: (chat: NewChat, createdAt: number, endsAt: number) => Effect.Effect<void>
    readonly keep: (id: ChatId) => Effect.Effect<void>
    /** They agreed on a date or cancelled it, so the chat ends at another time. */
    readonly setEnd: (id: ChatId, endsAt: number) => Effect.Effect<void>
    /** One of the two said goodbye. The other one still sees the chat until `endsAt`. */
    readonly leave: (id: ChatId, by: UserId, endsAt: number) => Effect.Effect<void>
    /** The note that opened the chat has its answer. */
    readonly answer: (id: ChatId) => Effect.Effect<void>
    readonly remove: (id: ChatId) => Effect.Effect<void>
    readonly listFor: (userId: UserId) => Effect.Effect<ReadonlyArray<ListedChat>>
    /** All of their chats, or only those with one person. */
    readonly idsFor: (userId: UserId, only?: UserId) => Effect.Effect<ReadonlyArray<ChatId>>
    readonly standingOf: (people: readonly [Person, Person]) => Effect.Effect<Standing>
    /** Chats that are still listed although their standing is "gone". */
    readonly leftBehind: Effect.Effect<ReadonlyArray<ChatId>>
  }
>()("@tact/server/ChatDirectory") {
  static readonly layer = Layer.effect(
    ChatDirectory,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient

      /** On a row of `chats`: one of the two has blocked the other. */
      const isBlocked = sql`EXISTS (SELECT 1 FROM blocks
        WHERE (user_id = person_a AND blocked_id = person_b)
          OR (user_id = person_b AND blocked_id = person_a))`

      return ChatDirectory.of({
        add: ({ id, people: [a, b], note }, createdAt, endsAt) =>
          sql`INSERT INTO chats (id, person_a, name_a, person_b, name_b, created_at, ends_at, note_from)
              VALUES (${id}, ${a.id}, ${a.name}, ${b.id}, ${b.name}, ${createdAt}, ${endsAt},
                ${note?.from ?? null})
              ON CONFLICT (id) DO NOTHING`.pipe(Effect.asVoid, Effect.orDie),

        keep: (id) =>
          sql`UPDATE chats SET ends_at = NULL WHERE id = ${id}`.pipe(Effect.asVoid, Effect.orDie),

        setEnd: (id, endsAt) =>
          sql`UPDATE chats SET ends_at = ${endsAt} WHERE id = ${id}`.pipe(
            Effect.asVoid,
            Effect.orDie,
          ),

        leave: (id, by, endsAt) =>
          sql`UPDATE chats SET left_by = ${by}, ends_at = ${endsAt} WHERE id = ${id}`.pipe(
            Effect.asVoid,
            Effect.orDie,
          ),

        answer: (id) =>
          sql`UPDATE chats SET note_from = NULL WHERE id = ${id}`.pipe(Effect.asVoid, Effect.orDie),

        remove: (id) => sql`DELETE FROM chats WHERE id = ${id}`.pipe(Effect.asVoid, Effect.orDie),

        listFor: Effect.fn("ChatDirectory.listFor")(function* (userId) {
          const now = yield* Clock.currentTimeMillis
          const rows = yield* sql`
            SELECT id, person_a, name_a, person_b, name_b, ends_at, note_from FROM chats
            WHERE (person_a = ${userId} OR person_b = ${userId})
              AND (left_by IS NULL OR left_by <> ${userId})
              AND (ends_at IS NULL OR ends_at > ${now}) AND NOT ${isBlocked}
            ORDER BY created_at DESC`.pipe(Effect.flatMap(decodeRows), Effect.orDie)
          return rows.map((row) => ({
            id: row.id,
            peer:
              row.person_a === userId
                ? { id: row.person_b, name: row.name_b }
                : { id: row.person_a, name: row.name_a },
            photo: null,
            about: null,
            endsAt: row.ends_at,
            unanswered: row.note_from === userId,
          }))
        }),

        idsFor: (userId, only) =>
          sql`
            SELECT id FROM chats WHERE (person_a = ${userId} OR person_b = ${userId})
              ${only === undefined ? sql`` : sql`AND (person_a = ${only} OR person_b = ${only})`}`.pipe(
            Effect.flatMap(decodeIds),
            Effect.map((rows) => rows.map((row) => row.id)),
            Effect.orDie,
          ),

        standingOf: Effect.fn("ChatDirectory.standingOf")(function* ([a, b]) {
          const people = yield* sql`
            SELECT user_id AS id, EXISTS (SELECT 1 FROM consents
              WHERE consents.user_id = profiles.user_id AND about = 'matching'
                AND withdrawn_at IS NULL) AS agrees
            FROM profiles WHERE user_id IN (${a.id}, ${b.id}) AND NOT EXISTS (
              SELECT 1 FROM blocks WHERE (blocks.user_id = ${a.id} AND blocked_id = ${b.id})
                OR (blocks.user_id = ${b.id} AND blocked_id = ${a.id}))`.pipe(
            Effect.flatMap(decodeAgreeing),
            Effect.orDie,
          )
          if (people.length < 2) return "gone"
          return people.every((person) => person.agrees) ? "open" : "paused"
        }),

        leftBehind: sql`
          SELECT id FROM chats WHERE person_a NOT IN (SELECT "id" FROM "user")
            OR person_b NOT IN (SELECT "id" FROM "user") OR ${isBlocked} LIMIT 200`.pipe(
          Effect.flatMap(decodeIds),
          Effect.map((rows) => rows.map((row) => row.id)),
          Effect.orDie,
        ),
      })
    }),
  )
}
