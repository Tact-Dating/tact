import { Badge, PICKS_FOR_BADGE, UserId } from "@tact/api"
import { Clock, Context, Duration, Effect, Layer, Random, Schema } from "effect"
import { SqlClient } from "effect/sql"

/** A pick starts to count at some moment between these two. */
export const COUNTS_AFTER = { min: Duration.days(1), max: Duration.days(4) } as const

const decodeEarned = Schema.decodeUnknownEffect(
  Schema.Array(Schema.Struct({ receiver_id: UserId, badge: Badge })),
)

/** What people picked about each other after a date. */
export class Badges extends Context.Service<
  Badges,
  {
    /** Picking the same one again after another date changes nothing. */
    readonly pick: (by: UserId, about: UserId, badges: ReadonlyArray<Badge>) => Effect.Effect<void>
    /** The badges that enough people picked, the ones picked most often first. */
    readonly earnedBy: (
      ids: ReadonlyArray<UserId>,
    ) => Effect.Effect<ReadonlyMap<UserId, ReadonlyArray<Badge>>>
  }
>()("@tact/server/Badges") {
  static readonly layer = Layer.effect(
    Badges,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      return Badges.of({
        pick: Effect.fn("Badges.pick")(function* (by, about, badges) {
          const { min, max } = COUNTS_AFTER
          const wait = yield* Random.nextIntBetween(Duration.toMillis(min), Duration.toMillis(max))
          const countsFrom = (yield* Clock.currentTimeMillis) + wait
          // One of the two can have deleted the account a moment ago.
          yield* sql`
            INSERT INTO badge_picks (receiver_id, giver_id, badge, counts_from)
            SELECT receiver."id", giver."id", value, ${countsFrom}
            FROM "user" AS receiver, "user" AS giver, json_each(${JSON.stringify(badges)})
            WHERE receiver."id" = ${about} AND giver."id" = ${by}
            ON CONFLICT DO NOTHING`.pipe(Effect.orDie)
        }),
        earnedBy: Effect.fn("Badges.earnedBy")(function* (ids) {
          const earned = new Map<UserId, ReadonlyArray<Badge>>()
          if (ids.length === 0) return earned
          const now = yield* Clock.currentTimeMillis
          const rows = yield* sql`
            SELECT receiver_id, badge FROM badge_picks
            WHERE receiver_id IN ${sql.in(ids)} AND counts_from <= ${now}
            GROUP BY receiver_id, badge HAVING COUNT(*) >= ${PICKS_FOR_BADGE}
            ORDER BY COUNT(*) DESC, badge`.pipe(Effect.flatMap(decodeEarned), Effect.orDie)
          for (const { receiver_id: id, badge } of rows) {
            earned.set(id, [...(earned.get(id) ?? []), badge])
          }
          return earned
        }),
      })
    }),
  )
}
