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

const decodeRows = Schema.decodeUnknownEffect(Schema.Array(ChatRow))

/** The list of chats in D1, so a person can find theirs. Holds no messages. */
export class ChatDirectory extends Context.Service<
  ChatDirectory,
  {
    readonly add: (chat: NewChat, createdAt: number, endsAt: number) => Effect.Effect<void>
    readonly keep: (id: ChatId) => Effect.Effect<void>
    readonly remove: (id: ChatId) => Effect.Effect<void>
    readonly listFor: (userId: UserId) => Effect.Effect<ReadonlyArray<ChatSummary>>
  }
>()("@tact/server/ChatDirectory") {
  static readonly layer = Layer.effect(
    ChatDirectory,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient

      return ChatDirectory.of({
        add: ({ id, people: [a, b] }, createdAt, endsAt) =>
          sql`INSERT INTO chats (id, person_a, name_a, person_b, name_b, created_at, ends_at)
              VALUES (${id}, ${a.id}, ${a.name}, ${b.id}, ${b.name}, ${createdAt}, ${endsAt})
              ON CONFLICT (id) DO NOTHING`.pipe(Effect.asVoid, Effect.orDie),

        keep: (id) =>
          sql`UPDATE chats SET ends_at = NULL WHERE id = ${id}`.pipe(Effect.asVoid, Effect.orDie),

        remove: (id) => sql`DELETE FROM chats WHERE id = ${id}`.pipe(Effect.asVoid, Effect.orDie),

        listFor: Effect.fn("ChatDirectory.listFor")(function* (userId) {
          const now = yield* Clock.currentTimeMillis
          const rows = yield* sql`
            SELECT id, person_a, name_a, person_b, name_b, ends_at FROM chats
            WHERE (person_a = ${userId} OR person_b = ${userId})
              AND (ends_at IS NULL OR ends_at > ${now})
            ORDER BY created_at DESC`.pipe(Effect.flatMap(decodeRows), Effect.orDie)
          return rows.map((row) => ({
            id: row.id,
            peer:
              row.person_a === userId
                ? { id: row.person_b, name: row.name_b }
                : { id: row.person_a, name: row.name_a },
            endsAt: row.ends_at,
          }))
        }),
      })
    }),
  )
}
