import {
  COMPARING_CONSENT,
  type ComparingConsent,
  type PhotoMatches as Matches,
  PhotoId,
  UserId,
} from "@tact/api"
import { Clock, Context, Effect, Layer, Schema } from "effect"
import { SqlClient } from "effect/sql"

const decodeAgreed = Schema.decodeUnknownEffect(
  Schema.Array(Schema.Struct({ agreed: Schema.BooleanFromBit })),
)
const decodeMatches = Schema.decodeUnknownEffect(
  Schema.Array(Schema.Struct({ id: PhotoId, matched_at: Schema.Int })),
)
const decodeCounts = Schema.decodeUnknownEffect(
  Schema.Array(Schema.Struct({ user_id: UserId, count: Schema.Int })),
)

/**
 * Which photos show the face from the face check, for people who agreed to let their phone compare
 * them. The feed, the hidden score, moderators and copies of profiles must never use it.
 */
export class PhotoMatches extends Context.Service<
  PhotoMatches,
  {
    /** Null while it is off. */
    readonly mine: (id: UserId) => Effect.Effect<Matches | null>
    readonly agree: (id: UserId, consent: ComparingConsent) => Effect.Effect<void>
    /** Does nothing without the consent. Matches of other photos stay. */
    readonly add: (
      id: UserId,
      photos: ReadonlyArray<PhotoId>,
      appProof: string | null,
    ) => Effect.Effect<void>
    /** Takes the consent back and deletes the matches. It also works while it is off. */
    readonly stop: (id: UserId) => Effect.Effect<void>
    /** How many photos match that others see. Leaves out people without any. */
    readonly countsOf: (ids: ReadonlyArray<UserId>) => Effect.Effect<ReadonlyMap<UserId, number>>
  }
>()("@tact/server/PhotoMatches") {
  static readonly layer = ({ isOn }: { readonly isOn: boolean }) =>
    Layer.effect(
      PhotoMatches,
      Effect.gen(function* () {
        const sql = yield* SqlClient.SqlClient

        const agreed = (id: UserId) => sql`EXISTS (SELECT 1 FROM consents
          WHERE user_id = ${id} AND about = 'comparing'
            AND version = ${COMPARING_CONSENT.version} AND withdrawn_at IS NULL)`

        return PhotoMatches.of({
          mine: Effect.fn("PhotoMatches.mine")(function* (id) {
            if (!isOn) return null
            const [consent] = yield* sql`SELECT ${agreed(id)} AS agreed`.pipe(
              Effect.flatMap(decodeAgreed),
            )
            const matches = yield* sql`
              SELECT id, matched_at FROM photos
              WHERE user_id = ${id} AND matched_at IS NOT NULL ORDER BY place`.pipe(
              Effect.flatMap(decodeMatches),
            )
            return {
              agreed: consent?.agreed === true,
              photos: matches.map((match) => match.id),
              at: matches.length === 0 ? null : Math.max(...matches.map((each) => each.matched_at)),
            }
          }, Effect.orDie),
          agree: Effect.fn("PhotoMatches.agree")(function* (id, { version, language }) {
            if (!isOn) return
            const now = yield* Clock.currentTimeMillis
            yield* sql`
              INSERT INTO consents (user_id, about, version, language, given_at)
              SELECT ${id}, 'comparing', ${version}, ${language}, ${now}
              WHERE NOT ${agreed(id)}`
          }, Effect.orDie),
          add: Effect.fn("PhotoMatches.add")(function* (id, photos, appProof) {
            if (!isOn) return
            const now = yield* Clock.currentTimeMillis
            yield* sql`
              UPDATE photos SET matched_at = ${now}, match_proof = ${appProof}
              WHERE user_id = ${id} AND kind = 'photo' AND ${sql.in("id", photos)}
                AND ${agreed(id)}`
          }, Effect.orDie),
          stop: Effect.fn("PhotoMatches.stop")(function* (id) {
            const now = yield* Clock.currentTimeMillis
            // The consent first, so that nothing new is stored in between.
            yield* sql`
              UPDATE consents SET withdrawn_at = ${now}
              WHERE user_id = ${id} AND about = 'comparing' AND withdrawn_at IS NULL`
            yield* sql`
              UPDATE photos SET matched_at = NULL, match_proof = NULL WHERE user_id = ${id}`
          }, Effect.orDie),
          countsOf: Effect.fn("PhotoMatches.countsOf")(function* (ids) {
            if (!isOn || ids.length === 0) return new Map()
            const rows = yield* sql`
              SELECT user_id, COUNT(*) AS count FROM photos
              WHERE user_id IN (SELECT value FROM json_each(${JSON.stringify(ids)}))
                AND matched_at IS NOT NULL AND state IN ('shown', 'blurred')
              GROUP BY user_id`.pipe(Effect.flatMap(decodeCounts))
            return new Map(rows.map(({ user_id, count }) => [user_id, count]))
          }, Effect.orDie),
        })
      }),
    )
}
