import { ACTIVE_FOR, MISSED_COUNTS_FOR, PICKS_FOR_BADGE, UserId } from "@tact/api"
import { ScoredPerson } from "@tact/api/moderation"
import { Clock, Context, Duration, Effect, Layer, Schema } from "effect"
import { SqlClient, type Statement } from "effect/sql"
import { type More, moreIf, runAll } from "../runAll.ts"
import { SCORE_LOOKS_BACK, scoreOf } from "./score.ts"

/** What a chat can say about one of its two people. */
export const ScoreKind = Schema.Literals(["answered", "ignored", "came"])
export type ScoreKind = typeof ScoreKind.Type

export interface ScoreNote {
  /** Made up by the chat, another one for each of the two. */
  readonly id: string
  readonly person: UserId
  readonly kind: ScoreKind
  readonly at: number
}

export interface FeedScore {
  readonly isOn: boolean
  /** The first version of the consent that is enough. */
  readonly sinceConsent: number
}

/** A score is worked out again when it is older than this. */
const FRESH_FOR = Duration.days(1)

/** So many scores are worked out at once. */
export const SCORES_AT_ONCE = 100

/**
 * A note doesn't say which chat it is from. The list of ended chats has the same time, or a little
 * later when something failed at first.
 */
const SAME_END = Duration.hours(1)

const FactsRow = Schema.Struct({
  user_id: UserId,
  answered: Schema.Int,
  ignored: Schema.Int,
  came: Schema.Int,
  missed: Schema.BooleanFromBit,
  badges: Schema.Int,
  photos: Schema.Int,
  has_video: Schema.BooleanFromBit,
  has_line: Schema.BooleanFromBit,
  has_picks: Schema.BooleanFromBit,
  reports: Schema.Int,
  blockers: Schema.Int,
  liked: Schema.Int,
  skipped: Schema.Int,
  waiting: Schema.Int,
})
const decodeFacts = Schema.decodeUnknownEffect(Schema.Array(FactsRow))
const decodeScored = Schema.decodeUnknownEffect(
  Schema.Array(
    Schema.Struct({
      ...ScoredPerson.fields,
      parts: Schema.fromJsonString(ScoredPerson.fields.parts),
    }),
  ),
)

/**
 * One hidden number for each person, from how they behave and how complete their profile is. It
 * only changes the order of the feed. Nobody is left out because of it, and nobody is told.
 */
export class Scores extends Context.Service<
  Scores,
  {
    /** Without it nothing is noted or worked out, and the feed doesn't look at scores. */
    readonly isOn: boolean
    /** Whether someone agreed to an order like this. The id is a column or a value in a query. */
    readonly agreed: (id: Statement.Fragment) => Statement.Fragment
    /** Twice, it is noted once. Only for those who agreed and didn't object, never made-up people. */
    readonly note: (note: ScoreNote) => Effect.Effect<void>
    /** For the moderators' page of a test server, the highest first. */
    readonly all: Effect.Effect<ReadonlyArray<ScoredPerson>>
    /** Forgets what is too old, and works out the scores that are due. */
    readonly cleanUp: Effect.Effect<More>
  }
>()("@tact/server/Scores") {
  static readonly layer = (options: FeedScore) =>
    Layer.effect(
      Scores,
      Effect.gen(function* () {
        const sql = yield* SqlClient.SqlClient

        // Written out, because a statement takes only 100 values at Cloudflare.
        const since = sql.literal(String(options.sinceConsent))
        const agreed = (id: Statement.Fragment) => sql`EXISTS (SELECT 1 FROM consents
          WHERE consents.user_id = ${id} AND about = 'matching' AND version >= ${since}
            AND withdrawn_at IS NULL)`

        const workOut = Effect.gen(function* () {
          const now = yield* Clock.currentTimeMillis
          const since = now - Duration.toMillis(SCORE_LOOKS_BACK)
          const me = sql`profiles.user_id`
          const notes = (kind: ScoreKind) => sql`
            SELECT COUNT(*) FROM score_notes AS note
            WHERE note.user_id = ${me} AND kind = ${kind} AND noted_at > ${since}`
          // Nobody has to answer someone who scares them.
          const wasAfraid = sql`EXISTS (
            SELECT 1 FROM ended_chats AS chat WHERE chat.user_id = ${me}
              AND ABS(ended_at - noted_at) <= ${Duration.toMillis(SAME_END)}
              AND (EXISTS (SELECT 1 FROM blocks
                  WHERE blocks.user_id = ${me} AND blocked_id = other_id)
                OR EXISTS (SELECT 1 FROM reports
                  WHERE about_id = other_id AND from_id = ${me})))`
          const facts = yield* sql`
            SELECT user_id,
              (${notes("answered")}) AS answered,
              (${notes("ignored")} AND NOT ${wasAfraid}) AS ignored,
              (${notes("came")}) AS came,
              EXISTS (SELECT 1 FROM missed_dates LEFT JOIN decisions ON decisions.id = decision_id
                WHERE missed_dates.about_id = ${me} AND counts = 1 AND reversed IS NOT 1
                  AND starts_at > ${now - Duration.toMillis(MISSED_COUNTS_FOR)}) AS missed,
              (SELECT COUNT(*) FROM (SELECT 1 FROM badge_picks
                WHERE receiver_id = ${me} AND counts_from <= ${now}
                GROUP BY badge HAVING COUNT(*) >= ${PICKS_FOR_BADGE})) AS badges,
              (SELECT COUNT(*) FROM photos WHERE photos.user_id = ${me} AND kind = 'photo'
                AND state IN ('shown', 'blurred')) AS photos,
              EXISTS (SELECT 1 FROM photos WHERE photos.user_id = ${me} AND kind = 'video'
                AND state IN ('shown', 'blurred')) AS has_video,
              line <> '' AS has_line,
              here_for IS NOT NULL AND json_array_length(tastes) >= 3 AS has_picks,
              (SELECT COUNT(*) FROM decisions WHERE about_id = ${me} AND decided_at > ${since}
                AND measure IN ('warning', 'closed') AND reversed IS NOT 1
                AND EXISTS (SELECT 1 FROM reports
                  WHERE reports.about_id = ${me} AND decision_id = decisions.id)) AS reports,
              (SELECT COUNT(*) FROM blocks
                WHERE blocked_id = ${me} AND blocked_at > ${since}) AS blockers,
              (SELECT COUNT(*) FROM likes WHERE from_id = ${me} AND liked_at > ${since}) AS liked,
              (SELECT COUNT(*) FROM feed WHERE feed.user_id = ${me} AND skipped_at > ${since}
                AND NOT EXISTS (SELECT 1 FROM likes
                  WHERE from_id = ${me} AND to_id = shown_id)) AS skipped,
              (SELECT COUNT(*) FROM likes AS theirs WHERE to_id = ${me} AND liked_at > ${since}
                AND NOT EXISTS (SELECT 1 FROM likes
                  WHERE from_id = ${me} AND to_id = theirs.from_id)
                AND NOT EXISTS (SELECT 1 FROM feed WHERE feed.user_id = ${me}
                  AND shown_id = theirs.from_id AND skipped_at >= theirs.liked_at)) AS waiting
            FROM profiles
            WHERE set_up_at IS NOT NULL AND closed_by IS NULL AND demo = 0
              AND last_active_at > ${now - Duration.toMillis(ACTIVE_FOR)}
              AND ${agreed(me)}
              AND NOT EXISTS (SELECT 1 FROM score_objections
                WHERE score_objections.user_id = ${me})
              AND NOT EXISTS (SELECT 1 FROM scores WHERE scores.user_id = ${me}
                AND worked_out_at > ${now - Duration.toMillis(FRESH_FOR)})
            LIMIT ${SCORES_AT_ONCE}`.pipe(Effect.flatMap(decodeFacts))
          const scores = facts.map(({ user_id: id, ...row }) => {
            const { has_video: hasVideo, has_line: hasLine, has_picks: hasPicks, ...rest } = row
            const { parts, points, waiting } = scoreOf({ ...rest, hasVideo, hasLine, hasPicks })
            return { id, points, parts: JSON.stringify(parts), waiting }
          })
          // In one piece, because a statement takes only so many values.
          yield* sql`
            INSERT INTO scores (user_id, points, parts, waiting, worked_out_at)
            SELECT value ->> 'id', value ->> 'points', value ->> 'parts', value ->> 'waiting', ${now}
            FROM json_each(${JSON.stringify(scores)})
            -- One of them can have deleted the account a moment ago.
            WHERE value ->> 'id' IN (SELECT "id" FROM "user")
            ON CONFLICT (user_id) DO UPDATE SET points = excluded.points, parts = excluded.parts,
              waiting = excluded.waiting, worked_out_at = excluded.worked_out_at`
          return moreIf(facts.length === SCORES_AT_ONCE)
        })

        return Scores.of({
          isOn: options.isOn,
          agreed,
          note: Effect.fn("Scores.note")(function* ({ id, person, kind, at }) {
            if (!options.isOn) return
            yield* sql`
              INSERT INTO score_notes (id, user_id, kind, noted_at)
              SELECT ${id}, user_id, ${kind}, ${at} FROM profiles
              WHERE user_id = ${person} AND demo = 0 AND ${agreed(sql`profiles.user_id`)}
                AND user_id NOT IN (SELECT user_id FROM score_objections)
              ON CONFLICT (id) DO NOTHING`.pipe(Effect.orDie)
          }),
          all: sql`
            SELECT user_id AS id, COALESCE(name, '') AS name, points, parts, waiting
            FROM scores JOIN profiles USING (user_id)
            ORDER BY points DESC, user_id LIMIT 500`.pipe(
            Effect.flatMap(decodeScored),
            Effect.orDie,
            Effect.withSpan("Scores.all"),
          ),
          cleanUp: Effect.gen(function* () {
            const old = (yield* Clock.currentTimeMillis) - Duration.toMillis(SCORE_LOOKS_BACK)
            const mayNot = (table: string) => sql`(NOT ${agreed(sql`${sql(table)}.user_id`)}
              OR user_id IN (SELECT user_id FROM score_objections))`
            return yield* runAll([
              sql`DELETE FROM score_notes WHERE noted_at <= ${old} OR ${mayNot("score_notes")}`,
              sql`DELETE FROM scores WHERE worked_out_at <= ${old} OR ${mayNot("scores")}`,
              ...(options.isOn ? [workOut] : []),
            ])
          }).pipe(Effect.withSpan("Scores.cleanUp")),
        })
      }),
    )
}
