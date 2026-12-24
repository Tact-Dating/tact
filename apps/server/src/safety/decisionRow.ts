import {
  APPEAL_WITHIN,
  type Decision,
  DecisionId,
  DecisionNote,
  Measure,
  ReportReason,
} from "@tact/api"
import { Duration, Effect, Schema } from "effect"
import type { SqlConnection, Statement } from "effect/sql"

const DecisionRow = Schema.Struct({
  id: DecisionId,
  measure: Measure,
  rule: ReportReason,
  note: DecisionNote,
  decided_at: Schema.Int,
  appealed_at: Schema.NullOr(Schema.Int),
  reversed: Schema.NullOr(Schema.BooleanFromBit),
})
const decodeRows = Schema.decodeUnknownEffect(Schema.Array(DecisionRow))

const appealOf = (row: typeof DecisionRow.Type, now: number): Decision["appeal"] => {
  if (row.reversed !== null) return row.reversed ? "reversed" : "rejected"
  if (row.appealed_at !== null) return "waiting"
  return row.decided_at + Duration.toMillis(APPEAL_WITHIN) > now ? "possible" : "tooLate"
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
      })),
    ),
    Effect.orDie,
  )
