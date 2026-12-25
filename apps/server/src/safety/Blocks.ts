import { ageOn, type BlockedPerson, SeenBy, UserId } from "@tact/api"
import { Clock, Context, Effect, Layer, Schema } from "effect"
import { SqlClient } from "effect/sql"
import { ChatsOf } from "../chat/ChatsOf.ts"
import { dayInCountry } from "../country.ts"
import { Photos } from "../profiles/Photos.ts"

const decodeBlocked = Schema.decodeUnknownEffect(
  Schema.Array(
    Schema.Struct({
      blocked_id: UserId,
      name: Schema.NullOr(Schema.String),
      birth_date: Schema.String,
      seen_by: SeenBy,
    }),
  ),
)

/** Keeps two people away from each other. Feeds, Likes and ChatDirectory look at the table. */
export class Blocks extends Context.Service<
  Blocks,
  {
    /** Whether someone could have seen this person, in the feed, in a chat or through a link. */
    readonly haveMet: (me: UserId, other: UserId) => Effect.Effect<boolean>
    /** Ends their chat without a goodbye. Does nothing about someone they never met. */
    readonly add: (me: UserId, other: UserId) => Effect.Effect<void>
    /** The chat stays gone. */
    readonly remove: (me: UserId, other: UserId) => Effect.Effect<void>
    /** The last one first. */
    readonly list: (me: UserId) => Effect.Effect<ReadonlyArray<BlockedPerson>>
  }
>()("@tact/server/Blocks") {
  static readonly layer = Layer.effect(
    Blocks,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      const chatsOf = yield* ChatsOf
      const photos = yield* Photos

      const haveMet = Effect.fn("Blocks.haveMet")(function* (me: UserId, other: UserId) {
        const found = yield* sql`
          SELECT 1 FROM feed WHERE user_id = ${me} AND shown_id = ${other}
          UNION ALL SELECT 1 FROM blocks WHERE user_id = ${me} AND blocked_id = ${other}
          UNION ALL SELECT 1 FROM ended_chats WHERE user_id = ${me} AND other_id = ${other}
          UNION ALL SELECT 1 FROM chats WHERE (person_a = ${me} AND person_b = ${other})
            OR (person_a = ${other} AND person_b = ${me})
          UNION ALL SELECT 1 FROM invited WHERE (user_id = ${me} AND inviter_id = ${other})
            OR (user_id = ${other} AND inviter_id = ${me} AND answer = 'hello')`.pipe(Effect.orDie)
        return found.length > 0
      })

      return Blocks.of({
        haveMet,
        add: Effect.fn("Blocks.add")(function* (me, other) {
          if (!(yield* haveMet(me, other))) return
          const now = yield* Clock.currentTimeMillis
          // Who only sent a note keeps no name, and so sees no hidden photo in the list either.
          yield* sql`
            INSERT INTO blocks (user_id, blocked_id, name, blocked_at)
            SELECT ${me}, "id", COALESCE((
              SELECT CASE person_a WHEN ${me} THEN name_b ELSE name_a END FROM chats
              WHERE ((person_a = ${me} AND person_b = ${other})
                OR (person_a = ${other} AND person_b = ${me}))
                AND note_from IS NOT ${me} LIMIT 1), (
              SELECT name FROM ended_chats
              WHERE user_id = ${me} AND other_id = ${other} AND unanswered = 0)), ${now}
            FROM "user" WHERE "id" = ${other}
            ON CONFLICT (user_id, blocked_id) DO NOTHING`.pipe(Effect.orDie)
          // An old like must not open a chat at once after unblocking.
          yield* sql`
            DELETE FROM likes WHERE (from_id = ${me} AND to_id = ${other})
              OR (from_id = ${other} AND to_id = ${me})`.pipe(Effect.orDie)
          yield* chatsOf.lookAgain(me, other)
        }),
        remove: Effect.fn("Blocks.remove")(function* (me, other) {
          yield* sql`
            DELETE FROM blocks WHERE user_id = ${me} AND blocked_id = ${other}`.pipe(Effect.orDie)
        }),
        list: Effect.fn("Blocks.list")(function* (me) {
          const rows = yield* sql`
            SELECT blocked_id, blocks.name, birth_date, seen_by
            FROM blocks JOIN profiles ON profiles.user_id = blocked_id
            WHERE blocks.user_id = ${me} AND birth_date IS NOT NULL
            ORDER BY blocked_at DESC`.pipe(Effect.flatMap(decodeBlocked), Effect.orDie)
          // Whoever hides their photos in the feed shows them only in a chat.
          const showing = rows.filter((row) => row.name !== null || row.seen_by === "everyone")
          const theirs = yield* photos.listForAll(showing.map((row) => row.blocked_id))
          const today = dayInCountry(yield* Clock.currentTimeMillis)
          return rows.map((row) => ({
            id: row.blocked_id,
            name: row.name,
            age: ageOn(today, row.birth_date),
            photo: theirs.get(row.blocked_id)?.[0] ?? null,
          }))
        }),
      })
    }),
  )
}
