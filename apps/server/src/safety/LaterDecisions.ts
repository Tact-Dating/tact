import { DateId, DecisionId, DecisionNote, ReportId, ReportReason, UserId } from "@tact/api"
import { NothingToDecide, TAKE_BACK_WITHIN, type WaitingDecision } from "@tact/api/moderation"
import { Clock, Context, Duration, Effect, Layer, Schema } from "effect"
import { SqlClient } from "effect/sql"
import { MissedDates } from "./MissedDates.ts"
import { Moderation } from "./Moderation.ts"
import { writeDownWith } from "./writeDown.ts"

const Answer = Schema.Union([
  Schema.TaggedStruct("Case", {
    reports: Schema.Array(ReportId),
    measure: Schema.NullOr(Schema.Literals(["warning", "faceCheck", "closed"])),
    rule: ReportReason,
    note: DecisionNote,
  }),
  Schema.TaggedStruct("Missed", { date: DateId, counts: Schema.Boolean }),
  Schema.TaggedStruct("Appeal", { decision: DecisionId, reversed: Schema.Boolean }),
])
type Answer = typeof Answer.Type

const AnswerText = Schema.fromJsonString(Answer)
const encodeAnswer = Schema.encodeEffect(AnswerText)
const decodeRows = Schema.decodeUnknownEffect(
  Schema.Array(
    Schema.Struct({
      id: DecisionId,
      about_id: UserId,
      moderator: Schema.String,
      answer: AnswerText,
      decided_at: Schema.Int,
      begins_at: Schema.Int,
    }),
  ),
)
type Row = Effect.Success<ReturnType<typeof decodeRows>>[number]

/** In the words of the log. */
const outcomeOf = (answer: Answer) => {
  if (answer._tag === "Case") return answer.measure ?? "nothing"
  if (answer._tag === "Missed") return answer.counts ? "counts" : "nothing"
  return answer.reversed ? "reversed" : "rejected"
}
const kinds = { Case: "case", Missed: "missed", Appeal: "appeal" } as const

/**
 * Decisions of moderators don't follow at once, so that a slip of the finger can be taken back
 * before anybody hears of it.
 */
export class LaterDecisions extends Context.Service<
  LaterDecisions,
  {
    /** Sent twice, it counts once. Fails when the question is answered already. */
    readonly decide: (
      by: string,
      decision: { readonly id: DecisionId; readonly about: UserId; readonly answer: Answer },
    ) => Effect.Effect<void, NothingToDecide>
    readonly takeBack: (by: string, id: DecisionId) => Effect.Effect<void, NothingToDecide>
    /** What nobody has heard of yet, the newest first. */
    readonly waiting: Effect.Effect<ReadonlyArray<WaitingDecision>>
    /** Does what is due. One that fails is tried again the next time. */
    readonly carryOut: Effect.Effect<void>
  }
>()("@tact/server/LaterDecisions") {
  static readonly layer = Layer.effect(
    LaterDecisions,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      const moderation = yield* Moderation
      const missedDates = yield* MissedDates
      const writeDown = writeDownWith(sql)

      /** Whether the question is still there, and nobody has answered it a moment ago. */
      const isOpen = Effect.fnUntraced(function* (about: UserId, answer: Answer) {
        const isAnswered = (key: string, id: string) =>
          sql`SELECT 1 FROM waiting_decisions WHERE answer ->> ${key} = ${id}`
        switch (answer._tag) {
          case "Case": {
            const open = yield* sql`
              SELECT 1 FROM reports WHERE about_id = ${about} AND closed_at IS NULL
                AND id IN (SELECT value FROM json_each(${JSON.stringify(answer.reports)}))
                AND id NOT IN (SELECT report.value
                  FROM waiting_decisions, json_each(answer, '$.reports') AS report)`
            return open.length > 0
          }
          case "Missed": {
            const dates = yield* missedDates.factsAbout(about)
            const waits = dates.some(({ date, next }) => date === answer.date && next !== null)
            return waits && (yield* isAnswered("date", answer.date)).length === 0
          }
          case "Appeal": {
            const open = yield* sql`
              SELECT 1 FROM decisions WHERE id = ${answer.decision} AND about_id = ${about}
                AND appealed_at IS NOT NULL AND reversed IS NULL`
            return open.length > 0 && (yield* isAnswered("decision", answer.decision)).length === 0
          }
        }
      }, Effect.orDie)

      const carryOutOne = ({ id, about_id: about, moderator: by, answer }: Row) => {
        switch (answer._tag) {
          case "Case":
            return moderation.decideCase(by, { ...answer, id, about })
          case "Missed":
            return missedDates.decide(by, { ...answer, id })
          case "Appeal":
            return moderation.decideAppeal(by, answer.decision, answer.reversed)
        }
      }

      const remove = (id: DecisionId) =>
        sql`DELETE FROM waiting_decisions WHERE id = ${id}`.pipe(Effect.orDie)

      return LaterDecisions.of({
        decide: Effect.fn("LaterDecisions.decide")(function* (by, { id, about, answer }) {
          const again = yield* sql`
            SELECT 1 FROM waiting_decisions WHERE id = ${id}
            UNION ALL SELECT 1 FROM decisions WHERE id = ${id}`.pipe(Effect.orDie)
          if (again.length > 0) return
          if (!(yield* isOpen(about, answer))) return yield* new NothingToDecide()
          const now = yield* Clock.currentTimeMillis
          yield* sql`
            INSERT INTO waiting_decisions (id, about_id, moderator, answer, decided_at, begins_at)
            VALUES (${id}, ${about}, ${by}, ${yield* Effect.orDie(encodeAnswer(answer))}, ${now},
              ${now + Duration.toMillis(TAKE_BACK_WITHIN)})
            ON CONFLICT (id) DO NOTHING`.pipe(Effect.orDie)
        }),
        takeBack: Effect.fn("LaterDecisions.takeBack")(function* (by, id) {
          const [row] = yield* sql`
            DELETE FROM waiting_decisions
            WHERE id = ${id} AND begins_at > ${yield* Clock.currentTimeMillis}
            RETURNING *`.pipe(Effect.flatMap(decodeRows), Effect.orDie)
          if (row === undefined) return yield* new NothingToDecide()
          yield* writeDown(by, "tookBack", row.about_id, outcomeOf(row.answer))
        }),
        waiting: sql`SELECT * FROM waiting_decisions ORDER BY decided_at DESC`.pipe(
          Effect.flatMap(decodeRows),
          Effect.map((rows) =>
            rows.map(({ answer, ...row }) => ({
              id: row.id,
              about: row.about_id,
              by: row.moderator,
              what: kinds[answer._tag],
              outcome: outcomeOf(answer),
              decidedAt: row.decided_at,
              until: row.begins_at,
            })),
          ),
          Effect.orDie,
          Effect.withSpan("LaterDecisions.waiting"),
        ),
        carryOut: Effect.gen(function* () {
          const due = yield* sql`
            SELECT * FROM waiting_decisions WHERE begins_at <= ${yield* Clock.currentTimeMillis}
            ORDER BY decided_at`.pipe(Effect.flatMap(decodeRows), Effect.orDie)
          for (const row of due) {
            yield* carryOutOne(row).pipe(
              // Something else has settled it in the meantime, like locked material.
              Effect.catchTag("NothingToDecide", () => Effect.void),
              Effect.andThen(remove(row.id)),
              Effect.catchCause((cause) =>
                Effect.logError("A moderator's decision was not carried out", cause),
              ),
            )
          }
        }).pipe(Effect.withSpan("LaterDecisions.carryOut")),
      })
    }),
  )
}
