import {
  APPEAL_WITHIN,
  type Decision,
  DecisionId,
  DecisionNote,
  DecisionRule,
  Measure,
} from "@tact/api"
import { Duration, Effect, Schema } from "effect"
import type { SqlConnection, Statement } from "effect/sql"

/** When they would have begun. As the database groups them, they have no order. */
export const CancelledDates = Schema.NullOr(Schema.fromJsonString(Schema.Array(Schema.Int)))
export const inOrder = (cancelled: typeof CancelledDates.Type) =>
  [...(cancelled ?? [])].sort((a, b) => a - b)

const DecisionRow = Schema.Struct({
  id: DecisionId,
  measure: Measure,
  rule: DecisionRule,
  note: DecisionNote,
  decided_at: Schema.Int,
  decided_by: Schema.String,
  missed_at: Schema.NullOr(Schema.Int),
  cancelled: CancelledDates,
  pause_lasts: Schema.NullOr(Schema.Int),
  pause_left: Schema.NullOr(Schema.Int),
  paused_until: Schema.NullOr(Schema.Int),
  appealed_at: Schema.NullOr(Schema.Int),
  reversed: Schema.NullOr(Schema.BooleanFromBit),
})
const decodeRows = Schema.decodeUnknownEffect(Schema.Array(DecisionRow))

/** Stands where the name of a moderator would, for what is sent without one. */
export const BY_ITSELF = "Tact"

const appealOf = (row: typeof DecisionRow.Type, now: number): Decision["appeal"] => {
  if (row.reversed !== null) return row.reversed ? "reversed" : "rejected"
  if (row.appealed_at !== null) return "waiting"
  return row.decided_at + Duration.toMillis(APPEAL_WITHIN) > now ? "possible" : "tooLate"
}

const pauseOf = (row: typeof DecisionRow.Type, now: number): Decision["pause"] => {
  const { pause_lasts: lasts, pause_left: left, paused_until: until } = row
  if (lasts === null) return null
  return { lasts, until, left: left ?? Math.max(0, (until ?? now) - now) }
}

/** Rows of `decisions` as the person they are about sees them. Not who decided. */
export const decisionsFrom = (
  rows: Statement.Statement<SqlConnection.Row>,
  now: number,
): Effect.Effect<ReadonlyArray<Decision>> =>
  rows.pipe(
    Effect.flatMap(decodeRows),
    Effect.map((all) =>
      all.map((row) => ({
        id: row.id,
        measure: row.measure,
        rule: row.rule,
        note: row.note,
        decidedAt: row.decided_at,
        appeal: appealOf(row, now),
        automatic: row.decided_by === BY_ITSELF,
        missedAt: row.missed_at,
        cancelled: inOrder(row.cancelled),
        pause: pauseOf(row, now),
      })),
    ),
    Effect.orDie,
  )
