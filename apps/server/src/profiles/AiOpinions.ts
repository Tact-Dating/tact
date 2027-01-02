import { PhotoId } from "@tact/api"
import { AiOpinion, HowClose, OPINIONS_SHOWN, PersonVerdict } from "@tact/api/moderation"
import { Clock, Duration, Effect, Schema } from "effect"
import type { SqlClient } from "effect/sql"
import type { AiAnswer } from "./aiLook.ts"

export const OPINIONS_STAY = Duration.days(90)

const decodeOpinions = Schema.decodeUnknownEffect(Schema.Array(AiOpinion))
const decodeCounts = Schema.decodeUnknownEffect(
  Schema.Array(Schema.Struct({ how: HowClose, photos: Schema.Int })),
)
const decodeApart = Schema.decodeUnknownEffect(
  Schema.Array(
    Schema.Struct({
      id: PhotoId,
      isVideo: Schema.BooleanFromBit,
      isThere: Schema.BooleanFromBit,
      ...AiOpinion.fields,
      how: HowClose,
      person: PersonVerdict,
      decidedBy: Schema.String,
      decidedAt: Schema.Int,
    }),
  ),
)

const decodeIds = Schema.decodeUnknownEffect(Schema.Array(Schema.Struct({ id: PhotoId })))

/** Compares what the AI decides about photos and videos with what moderators say afterwards. */
export const aiOpinions = (sql: SqlClient.SqlClient) => {
  const strictness = (column: "verdict" | "person") =>
    sql`CASE ${sql.literal(column)} WHEN 'shown' THEN 0 WHEN 'blurred' THEN 1 ELSE 2 END`
  const how = sql`CASE WHEN verdict = 'checking' THEN 'unsure' WHEN verdict = person THEN 'same'
    WHEN ${strictness("verdict")} < ${strictness("person")} THEN 'tooMild'
    ELSE 'tooStrict' END`

  return {
    /** What it decides. Never fails. A photo sent twice keeps its first opinion. */
    note: Effect.fn("AiOpinions.note")(function* (
      id: string,
      isVideo: boolean,
      ask: Effect.Effect<AiAnswer, unknown>,
    ) {
      const now = yield* Clock.currentTimeMillis
      const { said, verdict } = yield* ask.pipe(
        // Less than what an upload waits for, so that a slow answer is written down too.
        Effect.timeout("18 seconds"),
        Effect.catchCause((cause) =>
          Effect.as(Effect.logError("The AI gave no opinion", cause), {
            said: "NO ANSWER",
            verdict: "checking" as const,
          }),
        ),
      )
      yield* sql`
        INSERT INTO ai_opinions (photo_id, is_video, said, verdict, asked_at)
        VALUES (${id}, ${isVideo ? 1 : 0}, ${said}, ${verdict}, ${now})
        ON CONFLICT (photo_id) DO NOTHING`.pipe(Effect.orDie)
      return verdict
    }),

    /** Tells what the AI thought, now that a moderator has decided. Null when it wasn't asked. */
    compare: Effect.fn("AiOpinions.compare")(function* (
      by: string,
      id: PhotoId,
      person: PersonVerdict,
    ) {
      const now = yield* Clock.currentTimeMillis
      const [opinion] = yield* sql`
        UPDATE ai_opinions SET person = ${person}, decided_by = ${by}, decided_at = ${now}
        WHERE photo_id = ${id} AND person IS NULL RETURNING said, verdict`.pipe(
        Effect.flatMap(decodeOpinions),
        Effect.orDie,
      )
      return opinion ?? null
    }),

    results: Effect.gen(function* () {
      const counts = yield* sql`
        SELECT ${how} AS how, COUNT(*) AS photos FROM ai_opinions
        WHERE person IS NOT NULL GROUP BY 1`.pipe(Effect.flatMap(decodeCounts))
      const apart = yield* sql`
        SELECT * FROM (
          SELECT photo_id AS id, is_video AS isVideo, said, verdict, ${how} AS how, person,
            decided_by AS decidedBy, decided_at AS decidedAt,
            -- Those from chats aren't here, and nobody sees what is locked for the police.
            EXISTS (SELECT 1 FROM photos WHERE id = photo_id AND NOT EXISTS (
              SELECT 1 FROM reports WHERE about_id = user_id AND locked_at IS NOT NULL)) AS isThere
          FROM ai_opinions WHERE person IS NOT NULL)
        WHERE how <> 'same'
        ORDER BY how = 'tooMild' DESC, how = 'tooStrict' DESC, decidedAt DESC
        LIMIT ${OPINIONS_SHOWN}`.pipe(Effect.flatMap(decodeApart))
      // Nobody looks at photos from chats without a reason, so those are left out.
      const toCompare = yield* sql`
        SELECT id FROM ai_opinions JOIN photos ON id = photo_id JOIN profiles USING (user_id)
        WHERE person IS NULL AND state = verdict AND closed_by IS NULL
        ORDER BY asked_at DESC LIMIT ${OPINIONS_SHOWN}`.pipe(Effect.flatMap(decodeIds))
      const countOf = (which: HowClose) => counts.find((each) => each.how === which)?.photos ?? 0
      return {
        counts: {
          same: countOf("same"),
          tooMild: countOf("tooMild"),
          tooStrict: countOf("tooStrict"),
          unsure: countOf("unsure"),
        },
        toCompare: toCompare.map(({ id }) => id),
        apart,
      }
    }).pipe(Effect.orDie, Effect.withSpan("AiOpinions.results")),
  }
}

export type AiOpinions = ReturnType<typeof aiOpinions>
