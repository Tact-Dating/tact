import {
  APPEAL_WITHIN,
  type AppealReason,
  type DecisionId,
  ReportAnswer,
  type ReportId,
  type SafetyNews,
  type UserId,
} from "@tact/api"
import { Clock, Context, Duration, Effect, Layer, Schema } from "effect"
import { SqlClient } from "effect/sql"
import { decisionsFrom } from "./decisionRow.ts"
import { MissedDates } from "./MissedDates.ts"

const decodeLeft = Schema.decodeUnknownEffect(
  Schema.Array(Schema.Struct({ pause_left: Schema.NullOr(Schema.Int) })),
)
const decodeAnswers = Schema.decodeUnknownEffect(
  Schema.Array(Schema.Struct({ ...ReportAnswer.fields, acted: Schema.BooleanFromBit })),
)

/** Whether they can write now and could not before, or the other way round. */
interface Changed {
  readonly pauseChanged: boolean
}

/** What moderators decided, for the people it is about and for those who reported them. */
export class Decisions extends Context.Service<
  Decisions,
  {
    /** Does nothing for somebody else's decision, a second time, or when it is too late. */
    readonly appeal: (
      me: UserId,
      id: DecisionId,
      reason: AppealReason,
      note: string,
    ) => Effect.Effect<Changed>
    /** What they have not read yet, the oldest first. */
    readonly newsFor: (me: UserId) => Effect.Effect<SafetyNews>
    readonly markRead: (
      me: UserId,
      decisions: ReadonlyArray<DecisionId>,
      answers: ReadonlyArray<ReportId>,
    ) => Effect.Effect<Changed>
  }
>()("@tact/server/Decisions") {
  static readonly layer = Layer.effect(
    Decisions,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      const missedDates = yield* MissedDates

      return Decisions.of({
        appeal: Effect.fn("Decisions.appeal")(function* (me, id, reason, note) {
          const now = yield* Clock.currentTimeMillis
          // A refused photo on a profile has its own way, see Photos.appeal. One from a chat is
          // deleted, so nobody could look again.
          const appealed = sql`
            UPDATE decisions SET appealed_at = ${now}, known_at = COALESCE(known_at, ${now}),
              appeal_reason = ${reason},
              appeal_note = ${note.trim()},
              -- They can write until somebody has answered. The rest of a pause comes after that.
              pause_left = IIF(paused_until > ${now}, paused_until - ${now}, pause_left),
              paused_until = NULL
            WHERE id = ${id} AND about_id = ${me} AND measure NOT IN ('photo', 'chatPhoto') AND appealed_at IS NULL
              AND decided_at > ${now - Duration.toMillis(APPEAL_WITHIN)}
            RETURNING pause_left`
          const rows = yield* appealed.pipe(Effect.flatMap(decodeLeft), Effect.orDie)
          return { pauseChanged: rows.some((row) => row.pause_left !== null) }
        }),
        newsFor: Effect.fn("Decisions.newsFor")(function* (me) {
          const now = yield* Clock.currentTimeMillis
          const decisions = yield* decisionsFrom(
            // Of several about one photo only the last. The others are no longer true.
            sql`SELECT * FROM decisions AS news WHERE about_id = ${me} AND read_at IS NULL
                AND NOT EXISTS (SELECT 1 FROM decisions WHERE photo_id = news.photo_id
                  AND about_id = ${me} AND decided_at > news.decided_at)
                ORDER BY decided_at`,
            now,
          )
          const answers = yield* sql`
            SELECT id, decision_id IS NOT NULL AS acted,
              (SELECT name FROM blocks WHERE user_id = from_id AND blocked_id = about_id) AS name
            FROM reports WHERE from_id = ${me} AND closed_at IS NOT NULL AND read_at IS NULL
            ORDER BY closed_at`.pipe(Effect.flatMap(decodeAnswers), Effect.orDie)
          return { decisions, answers, missed: yield* missedDates.questionsFor(me) }
        }),
        markRead: Effect.fn("Decisions.markRead")(function* (me, decisions, answers) {
          const now = yield* Clock.currentTimeMillis
          const isIn = (ids: ReadonlyArray<string>) =>
            sql`id IN (SELECT value FROM json_each(${JSON.stringify(ids)}))`
          yield* sql`
            UPDATE decisions SET read_at = ${now}, known_at = COALESCE(known_at, ${now})
            WHERE about_id = ${me} AND ${isIn(decisions)}`.pipe(Effect.orDie)
          yield* sql`
            UPDATE reports SET read_at = ${now}
            WHERE from_id = ${me} AND closed_at IS NOT NULL AND ${isIn(answers)}`.pipe(Effect.orDie)
          const begun = yield* sql`
            UPDATE decisions SET paused_until = ${now} + pause_left, pause_left = NULL
            WHERE about_id = ${me} AND ${isIn(decisions)} AND pause_left IS NOT NULL
              AND reversed IS NOT 1 AND (appealed_at IS NULL OR reversed = 0)
            RETURNING id`.pipe(Effect.orDie)
          return { pauseChanged: begun.length > 0 }
        }),
      })
    }),
  )
}
