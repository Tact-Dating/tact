import {
  APPEAL_WITHIN,
  type DateId,
  LATE_CANCELS_COUNT_FOR,
  NO_DATES_FOR,
  TOO_MANY_LATE_CANCELS,
  type UserId,
} from "@tact/api"
import { Clock, Context, Duration, Effect, Layer } from "effect"
import { SqlClient } from "effect/sql"
import { newDecisionId } from "../region.ts"
import { BY_ITSELF } from "./decisionRow.ts"

/** An agreed date that was cancelled less than a day before. */
export interface LateCancel {
  readonly date: DateId
  readonly by: UserId
  readonly other: UserId
  readonly startsAt: number
  readonly cancelledAt: number
  /** The app has said what follows from one more. Without that, nothing follows from this one. */
  readonly warned: boolean
}

const COUNTS_FOR = Duration.toMillis(LATE_CANCELS_COUNT_FOR)

/**
 * People who keep cancelling shortly before. The third time in 14 days they can't plan new dates
 * for a week. It needs no moderator, because it is only counted, short, and they were warned.
 */
export class LateCancels extends Context.Service<
  LateCancels,
  {
    /**
     * Twice, it counts once. Never with the made-up people of the demo account. Says whether a
     * week without new dates begins with it.
     */
    readonly note: (cancel: LateCancel) => Effect.Effect<boolean>
    readonly cleanUp: Effect.Effect<void>
  }
>()("@tact/server/LateCancels") {
  static readonly layer = Layer.effect(
    LateCancels,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      return LateCancels.of({
        note: Effect.fn("LateCancels.note")(function* (cancel) {
          const { date, by, other, startsAt, cancelledAt, warned } = cancel
          yield* sql`
            INSERT INTO late_cancels (date_id, user_id, starts_at, cancelled_at)
            SELECT ${date}, ${by}, ${startsAt}, ${cancelledAt}
            WHERE (SELECT COUNT(*) FROM profiles WHERE user_id IN (${by}, ${other}) AND demo = 0) = 2
            ON CONFLICT (date_id) DO NOTHING`.pipe(Effect.orDie)
          if (!warned) return false
          const now = yield* Clock.currentTimeMillis
          const counts = sql`user_id = ${by} AND decision_id IS NULL
            AND cancelled_at > ${now - COUNTS_FOR}`
          // In one statement, so that two chats at once begin only one week.
          yield* sql`
            UPDATE late_cancels SET decision_id = ${newDecisionId()}
            WHERE ${counts}
              AND (SELECT COUNT(*) FROM late_cancels WHERE ${counts}) >= ${TOO_MANY_LATE_CANCELS}`.pipe(
            Effect.orDie,
          )
          // Also what was left behind when the server stopped here the last time.
          const lasts = Duration.toMillis(NO_DATES_FOR)
          const begun = yield* sql`
            INSERT INTO decisions (id, about_id, measure, rule, note, decided_at, decided_by,
              cancelled, pause_lasts, paused_until)
            SELECT decision_id, user_id, 'noDates', 'cancelled', '', ${now}, ${BY_ITSELF},
              json_group_array(starts_at), ${lasts}, ${now + lasts}
            FROM late_cancels WHERE user_id = ${by} AND decision_id IS NOT NULL
              AND NOT EXISTS (SELECT 1 FROM decisions WHERE decisions.id = decision_id)
            GROUP BY decision_id RETURNING id`.pipe(Effect.orDie)
          return begun.length > 0
        }),
        // The decision has the dates that led to it, but only for as long as it can be appealed.
        cleanUp: Effect.gen(function* () {
          const now = yield* Clock.currentTimeMillis
          yield* sql`DELETE FROM late_cancels WHERE cancelled_at <= ${now - COUNTS_FOR}`
          yield* sql`
            UPDATE decisions SET cancelled = NULL
            WHERE cancelled IS NOT NULL AND (appealed_at IS NULL OR reversed IS NOT NULL)
              AND COALESCE(answered_at, read_at, decided_at)
                <= ${now - Duration.toMillis(APPEAL_WITHIN)}`
        }).pipe(Effect.orDie, Effect.withSpan("LateCancels.cleanUp")),
      })
    }),
  )
}
