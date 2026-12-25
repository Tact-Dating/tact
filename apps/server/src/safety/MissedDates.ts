import {
  APPEAL_WITHIN,
  DateId,
  type DecisionId,
  MISSED_ASKED_AFTER,
  MISSED_COUNTS_FOR,
  MissedAnswer,
  MissedDate,
  PAUSES,
  UserId,
} from "@tact/api"
import {
  type MissedFacts,
  type MissedStep,
  NothingToDecide,
  WaitingMissed,
} from "@tact/api/moderation"
import { Clock, Context, Duration, Effect, Layer, Schema } from "effect"
import { SqlClient, type Statement } from "effect/sql"
import { newDecisionId } from "../region.ts"
import { BY_ITSELF } from "./decisionRow.ts"
import { writeDownWith } from "./writeDown.ts"

/** Somebody came to a date, waited, and says that the other one didn't come. */
export interface SaidMissed {
  readonly date: DateId
  readonly about: UserId
  readonly saidBy: UserId
  readonly startsAt: number
  readonly place: string
  readonly hereAt: number
  readonly saidAt: number
  /** When the other one left the chat instead. */
  readonly leftAt: number | null
}

const MissedRow = Schema.Struct({
  date_id: DateId,
  about_id: UserId,
  said_by: UserId,
  starts_at: Schema.Int,
  place: Schema.String,
  here_at: Schema.Int,
  said_at: Schema.Int,
  left_at: Schema.NullOr(Schema.Int),
  answer: Schema.NullOr(MissedAnswer),
  answered_at: Schema.NullOr(Schema.Int),
  counts: Schema.NullOr(Schema.BooleanFromBit),
  decision_id: Schema.NullOr(Schema.String),
  /** How many warnings and pauses they had read before this date, within the month before it. */
  before: Schema.Int,
})
type MissedRow = typeof MissedRow.Type
const decodeRows = Schema.decodeUnknownEffect(Schema.Array(MissedRow))
const decodeQuestions = Schema.decodeUnknownEffect(Schema.Array(MissedDate))
const decodeWaiting = Schema.decodeUnknownEffect(Schema.Array(WaitingMissed))

const MONTH = Duration.toMillis(MISSED_COUNTS_FOR)

const stepOf = ({ before }: MissedRow): MissedStep =>
  before === 0 ? "warning" : before === 1 ? "day" : "week"
const PAUSE_OF = { warning: null, day: PAUSES.second, week: PAUSES.later } as const

/**
 * People who agree on a date and don't come. One of the two says it, after waiting at the place.
 * The other one is asked the next day. Only the first warning is sent without a moderator.
 */
export class MissedDates extends Context.Service<
  MissedDates,
  {
    /** Without it nothing new is noted, and nobody is asked. */
    readonly isOn: boolean
    /** Twice, it is noted once. Never for the made-up people of the demo account. */
    readonly note: (missed: SaidMissed) => Effect.Effect<void>
    /** They came after all. */
    readonly takeBack: (date: DateId) => Effect.Effect<void>
    /** What this person still has to answer, the oldest first. */
    readonly questionsFor: (me: UserId) => Effect.Effect<ReadonlyArray<MissedDate>>
    /** Does nothing for somebody else's date, a second time, or too early. */
    readonly answer: (me: UserId, date: DateId, answer: MissedAnswer) => Effect.Effect<void>
    /** People with an answer about which a moderator has to decide. */
    readonly waiting: Effect.Effect<ReadonlyArray<WaitingMissed>>
    /** Everything that is known about the dates that someone missed. */
    readonly factsAbout: (about: UserId) => Effect.Effect<ReadonlyArray<MissedFacts>>
    readonly decide: (
      by: string,
      decision: { readonly id: DecisionId; readonly date: DateId; readonly counts: boolean },
    ) => Effect.Effect<void, NothingToDecide>
    readonly cleanUp: Effect.Effect<void>
  }
>()("@tact/server/MissedDates") {
  static readonly layer = (options: {
    readonly isOn: boolean
    readonly askedAfter?: Duration.Duration
  }) =>
    Layer.effect(
      MissedDates,
      Effect.gen(function* () {
        const sql = yield* SqlClient.SqlClient
        const writeDown = writeDownWith(sql)
        const ASKED_AFTER = Duration.toMillis(options.askedAfter ?? MISSED_ASKED_AFTER)

        /**
         * Only what they had read before this date began. Whoever misses two dates on one weekend
         * hasn't been warned before the second. An appeal shows as well that they have read it.
         */
        const columns = sql`missed_dates.*, (
          SELECT COUNT(*) FROM missed_dates AS earlier
          JOIN decisions ON decisions.id = earlier.decision_id
          WHERE earlier.about_id = missed_dates.about_id AND earlier.counts = 1
            AND decisions.reversed IS NOT 1
            AND earlier.starts_at > missed_dates.starts_at - ${MONTH}
            AND COALESCE(appealed_at, read_at) <= missed_dates.starts_at) AS before`

        const rowsOf = (which: Statement.Fragment) =>
          sql`SELECT ${columns} FROM missed_dates WHERE ${which} ORDER BY starts_at DESC`.pipe(
            Effect.flatMap(decodeRows),
            Effect.orDie,
          )

        /** Somebody else waited for the same person within a month, before or after. */
        const waitedForTwice = Effect.fnUntraced(function* (row: MissedRow) {
          const others = yield* sql`
            SELECT 1 FROM missed_dates WHERE about_id = ${row.about_id}
              AND said_by <> ${row.said_by} AND answer IN ('missed', 'wasThere')
              AND ABS(starts_at - ${row.starts_at}) < ${MONTH} LIMIT 1`.pipe(Effect.orDie)
          return others.length > 0
        })

        /** The same id again changes nothing. */
        const store = Effect.fnUntraced(function* (by: string, id: string, row: MissedRow) {
          const step = stepOf(row)
          const pause = PAUSE_OF[step] && Duration.toMillis(PAUSE_OF[step])
          const now = yield* Clock.currentTimeMillis
          yield* sql`
            INSERT INTO decisions (id, about_id, measure, rule, note, decided_at, decided_by,
              missed_at, pause_lasts, pause_left)
            VALUES (${id}, ${row.about_id}, ${pause === null ? "missedDate" : "noMessages"},
              'missedDate', '', ${now}, ${by}, ${row.starts_at}, ${pause}, ${pause})
            ON CONFLICT (id) DO NOTHING`.pipe(Effect.orDie)
          return step
        })

        const answer = Effect.fn("MissedDates.answer")(function* (
          me: UserId,
          date: DateId,
          said: MissedAnswer,
        ) {
          if (!options.isOn) return
          const now = yield* Clock.currentTimeMillis
          const mine = sql`date_id = ${date} AND about_id = ${me}`
          const [row] = yield* rowsOf(sql`${mine} AND starts_at <= ${now - ASKED_AFTER}`)
          if (row === undefined) return
          if (row.answer === null) {
            const isWarning = said === "missed" && stepOf(row) === "warning"
            const needsModerator =
              said === "missed" ? !isWarning : said === "wasThere" && (yield* waitedForTwice(row))
            yield* sql`
              UPDATE missed_dates SET answer = ${said}, answered_at = ${now},
                counts = ${needsModerator ? null : isWarning ? 1 : 0},
                decision_id = ${isWarning ? newDecisionId() : null}
              WHERE ${mine} AND answer IS NULL`.pipe(Effect.orDie)
          }
          // Also when it is sent again, because it stopped here the first time.
          const [after] = yield* rowsOf(mine)
          if (after?.answer !== "missed" || !after.counts || after.decision_id === null) return
          const known = yield* sql`
            SELECT 1 FROM decisions WHERE id = ${after.decision_id}`.pipe(Effect.orDie)
          if (known.length === 0) yield* store(BY_ITSELF, after.decision_id, after)
        })

        const decide: MissedDates["Service"]["decide"] = Effect.fn("MissedDates.decide")(function* (
          by,
          { id, date, counts },
        ) {
          const which = sql`date_id = ${date}`
          // First, so that two moderators at once decide only once.
          const decided = yield* sql`
              UPDATE missed_dates SET counts = ${counts ? 1 : 0},
                decision_id = ${counts ? id : null}
              WHERE ${which} AND answer IS NOT NULL AND counts IS NULL RETURNING date_id`.pipe(
            Effect.orDie,
          )
          const [row] = yield* rowsOf(which)
          // The page sends it again when it did not hear back.
          const isAgain = counts ? row?.decision_id === id : row?.counts === false
          if (row === undefined || (decided.length === 0 && !isAgain)) {
            return yield* new NothingToDecide()
          }
          const outcome = counts ? yield* store(by, id, row) : "nothing"
          if (decided.length > 0) yield* writeDown(by, "decidedMissed", row.about_id, outcome)
        })

        return MissedDates.of({
          isOn: options.isOn,
          note: (missed) =>
            sql`
              INSERT INTO missed_dates
                (date_id, about_id, said_by, starts_at, place, here_at, said_at, left_at)
              SELECT ${missed.date}, ${missed.about}, ${missed.saidBy}, ${missed.startsAt},
                ${missed.place}, ${missed.hereAt}, ${missed.saidAt}, ${missed.leftAt}
              WHERE (SELECT COUNT(*) FROM profiles
                WHERE user_id IN (${missed.about}, ${missed.saidBy}) AND demo = 0) = 2
              ON CONFLICT (date_id) DO NOTHING`.pipe(Effect.asVoid, Effect.orDie),
          takeBack: (date) =>
            sql`DELETE FROM missed_dates WHERE date_id = ${date} AND answer IS NULL`.pipe(
              Effect.asVoid,
              Effect.orDie,
            ),
          questionsFor: Effect.fn("MissedDates.questionsFor")(function* (me) {
            if (!options.isOn) return []
            const now = yield* Clock.currentTimeMillis
            // Longer ago than a month it couldn't count any more.
            return yield* sql`
              SELECT date_id AS id, starts_at AS startsAt, place FROM missed_dates
              WHERE about_id = ${me} AND answer IS NULL AND starts_at <= ${now - ASKED_AFTER}
                AND starts_at > ${now - MONTH} ORDER BY starts_at`.pipe(
              Effect.flatMap(decodeQuestions),
              Effect.orDie,
            )
          }),
          answer,
          waiting: sql`
            SELECT about_id AS about, COUNT(*) AS dates, MIN(answered_at) AS since
            FROM missed_dates WHERE answer IS NOT NULL AND counts IS NULL
            GROUP BY about_id ORDER BY since LIMIT 200`.pipe(
            Effect.flatMap(decodeWaiting),
            Effect.orDie,
          ),
          factsAbout: (about) =>
            rowsOf(sql`about_id = ${about}`).pipe(
              Effect.map((rows) =>
                rows.map((row) => ({
                  date: row.date_id,
                  startsAt: row.starts_at,
                  place: row.place,
                  saidBy: row.said_by,
                  hereAt: row.here_at,
                  saidAt: row.said_at,
                  leftAt: row.left_at,
                  answer: row.answer,
                  answeredAt: row.answered_at,
                  counts: row.counts,
                  next: row.answer !== null && row.counts === null ? stepOf(row) : null,
                })),
              ),
            ),
          decide,
          /**
           * What led to a decision stays for as long as someone can ask for another look at it, and
           * until that is answered. The rest is of no use after a month.
           */
          cleanUp: Effect.gen(function* () {
            const now = yield* Clock.currentTimeMillis
            yield* sql`
              DELETE FROM missed_dates WHERE starts_at <= ${now - MONTH}
                AND decision_id IS NULL AND (answer IS NULL OR counts = 0)`
            yield* sql`
              DELETE FROM missed_dates WHERE decision_id IS NOT NULL AND NOT EXISTS (
                SELECT 1 FROM decisions WHERE decisions.id = decision_id AND (
                  (appealed_at IS NOT NULL AND reversed IS NULL)
                  OR COALESCE(answered_at, read_at, ${now})
                    > ${now - Duration.toMillis(APPEAL_WITHIN)}))`
          }).pipe(Effect.orDie, Effect.withSpan("MissedDates.cleanUp")),
        })
      }),
    )
}
