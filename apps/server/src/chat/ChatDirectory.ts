import { ChatId, type ChatSummary, type Person, UserId } from "@tact/api"
import { Clock, Context, Effect, Layer, Schema } from "effect"
import { SqlClient } from "effect/sql"

export interface NewChat {
  readonly id: ChatId
  readonly people: readonly [Person, Person]
}

const ChatRow = Schema.Struct({
  id: ChatId,
  person_a: UserId,
  name_a: Schema.String,
  person_b: UserId,
  name_b: Schema.String,
  ends_at: Schema.NullOr(Schema.Int),
})

const decodeIds = Schema.decodeUnknownEffect(Schema.Array(Schema.Struct({ id: ChatId })))
const decodeAgreeing = Schema.decodeUnknownEffect(
  Schema.Array(
    Schema.Struct({
      id: UserId,
      agrees: Schema.BooleanFromBit,
      is_asked: Schema.BooleanFromBit,
    }),
  ),
)

/**
 * Whether two people can chat. "paused" means that one has withdrawn the consent. When it is
 * "stopped", a moderator waits for a new face check, and time doesn't count. "gone" means
 * that an account is deleted or closed, or one blocked the other.
 */
export type Standing = "open" | "paused" | "stopped" | "gone"

const decodeRows = Schema.decodeUnknownEffect(Schema.Array(ChatRow))

/** The list of chats in D1, so a person can find theirs. Holds no messages. */
export class ChatDirectory extends Context.Service<
  ChatDirectory,
  {
    readonly add: (chat: NewChat, createdAt: number, endsAt: number) => Effect.Effect<void>
    readonly keep: (id: ChatId) => Effect.Effect<void>
    /** After the time stood still, or started again. */
    readonly moveEnd: (id: ChatId, endsAt: number) => Effect.Effect<void>
    /** One of the two said goodbye. The other one still sees the chat until `endsAt`. */
    readonly leave: (id: ChatId, by: UserId, endsAt: number) => Effect.Effect<void>
    readonly remove: (id: ChatId) => Effect.Effect<void>
    readonly listFor: (userId: UserId) => Effect.Effect<ReadonlyArray<ChatSummary>>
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

      /** On a row of `chats`: one blocked the other, or a moderator closed an account. */
      const isOver = sql`(EXISTS (SELECT 1 FROM blocks
        WHERE (user_id = person_a AND blocked_id = person_b)
          OR (user_id = person_b AND blocked_id = person_a))
        OR EXISTS (SELECT 1 FROM profiles
          WHERE user_id IN (person_a, person_b) AND closed_by IS NOT NULL))`

      return ChatDirectory.of({
        add: ({ id, people: [a, b] }, createdAt, endsAt) =>
          sql`INSERT INTO chats (id, person_a, name_a, person_b, name_b, created_at, ends_at)
              VALUES (${id}, ${a.id}, ${a.name}, ${b.id}, ${b.name}, ${createdAt}, ${endsAt})
              ON CONFLICT (id) DO NOTHING`.pipe(Effect.asVoid, Effect.orDie),

        keep: (id) =>
          sql`UPDATE chats SET ends_at = NULL WHERE id = ${id}`.pipe(Effect.asVoid, Effect.orDie),

        moveEnd: (id, endsAt) =>
          sql`UPDATE chats SET ends_at = ${endsAt} WHERE id = ${id} AND ends_at IS NOT NULL`.pipe(
            Effect.asVoid,
            Effect.orDie,
          ),

        leave: (id, by, endsAt) =>
          sql`UPDATE chats SET left_by = ${by}, ends_at = ${endsAt} WHERE id = ${id}`.pipe(
            Effect.asVoid,
            Effect.orDie,
          ),

        remove: (id) => sql`DELETE FROM chats WHERE id = ${id}`.pipe(Effect.asVoid, Effect.orDie),

        listFor: Effect.fn("ChatDirectory.listFor")(function* (userId) {
          const now = yield* Clock.currentTimeMillis
          const rows = yield* sql`
            SELECT id, person_a, name_a, person_b, name_b, ends_at FROM chats
            WHERE (person_a = ${userId} OR person_b = ${userId})
              AND (left_by IS NULL OR left_by <> ${userId})
              AND (ends_at IS NULL OR ends_at > ${now}) AND NOT ${isOver}
            ORDER BY created_at DESC`.pipe(Effect.flatMap(decodeRows), Effect.orDie)
          return rows.map((row) => ({
            id: row.id,
            peer:
              row.person_a === userId
                ? { id: row.person_b, name: row.name_b }
                : { id: row.person_a, name: row.name_a },
            photo: null,
            endsAt: row.ends_at,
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
                AND withdrawn_at IS NULL) AS agrees,
              EXISTS (SELECT 1 FROM face_checks WHERE face_checks.user_id = profiles.user_id
                AND asked_again_at IS NOT NULL) AS is_asked
            FROM profiles WHERE user_id IN (${a.id}, ${b.id}) AND closed_by IS NULL AND NOT EXISTS (
              SELECT 1 FROM blocks WHERE (blocks.user_id = ${a.id} AND blocked_id = ${b.id})
                OR (blocks.user_id = ${b.id} AND blocked_id = ${a.id}))`.pipe(
            Effect.flatMap(decodeAgreeing),
            Effect.orDie,
          )
          if (people.length < 2) return "gone"
          if (people.some((person) => person.is_asked)) return "stopped"
          return people.every((person) => person.agrees) ? "open" : "paused"
        }),

        leftBehind: sql`
          SELECT id FROM chats WHERE person_a NOT IN (SELECT "id" FROM "user")
            OR person_b NOT IN (SELECT "id" FROM "user") OR ${isOver} LIMIT 200`.pipe(
          Effect.flatMap(decodeIds),
          Effect.map((rows) => rows.map((row) => row.id)),
          Effect.orDie,
        ),
      })
    }),
  )
}
