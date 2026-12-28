import { DecisionId, type UserId } from "@tact/api"
import { Clock, Context, Duration, Effect, Layer, Schema } from "effect"
import { SqlClient } from "effect/sql"
import { fingerprintOf, isSamePhoto } from "./fingerprint.ts"

/** The privacy policy promises it. */
export const FINGERPRINTS_STAY = Duration.days(365)

const decodeRows = Schema.decodeUnknownEffect(
  Schema.Array(Schema.Struct({ fingerprint: Schema.String, own: Schema.NullOr(DecisionId) })),
)

/** Squeezes a photo to the small square of colors that a fingerprint is made from. */
export type Squeeze<R = never> = (jpeg: Uint8Array) => Effect.Effect<Uint8Array, unknown, R>

/** A photo that looks like one a moderator took down. */
export interface KnownPhoto {
  /** The decision, if it was about a photo of the same person. */
  readonly own: DecisionId | null
}

/**
 * Remembers what photos looked like that a moderator took down, so that nobody has to look at
 * the same one again. Nothing here ever fails: without a fingerprint, a photo is checked like
 * any other.
 */
export class TakenDown extends Context.Service<
  TakenDown,
  {
    readonly remember: (decision: DecisionId, jpeg: Uint8Array) => Effect.Effect<void>
    /** After an appeal that was right. */
    readonly forget: (decision: DecisionId) => Effect.Effect<void>
    readonly find: (owner: UserId, jpeg: Uint8Array) => Effect.Effect<KnownPhoto | null>
    /** To try out how close two photos are. Stores nothing. */
    readonly fingerprint: (jpeg: Uint8Array) => Effect.Effect<string | null>
  }
>()("@tact/server/TakenDown") {
  /** Null where nothing can open a photo. */
  static readonly layer = <R = never>(squeeze: Squeeze<R> | null) =>
    Layer.effect(
      TakenDown,
      Effect.gen(function* () {
        const sql = yield* SqlClient.SqlClient
        const runtime = yield* Effect.context<R>()

        const fingerprint = (jpeg: Uint8Array) =>
          squeeze === null
            ? Effect.succeed(null)
            : squeeze(jpeg).pipe(
                Effect.map(fingerprintOf),
                Effect.timeout("10 seconds"),
                Effect.catchCause((cause) =>
                  Effect.as(Effect.logError("A photo got no fingerprint", cause), null),
                ),
                Effect.provideContext(runtime),
              )

        return TakenDown.of({
          fingerprint,
          remember: Effect.fn("TakenDown.remember")(function* (decision, jpeg) {
            const made = yield* fingerprint(jpeg)
            if (made === null) return
            yield* sql`
              INSERT INTO fingerprints (decision_id, fingerprint, taken_down_at)
              VALUES (${decision}, ${made}, ${yield* Clock.currentTimeMillis})
              ON CONFLICT (decision_id) DO NOTHING`.pipe(Effect.orDie)
          }),
          forget: Effect.fn("TakenDown.forget")(function* (decision) {
            yield* sql`DELETE FROM fingerprints WHERE decision_id = ${decision}`.pipe(Effect.orDie)
          }),
          find: Effect.fn("TakenDown.find")(function* (owner, jpeg) {
            // All of them, because a database can't tell which ones are close. Thousands are fine.
            const known = yield* sql`
              SELECT fingerprint, decisions.id AS own FROM fingerprints
              LEFT JOIN decisions ON decisions.id = decision_id AND about_id = ${owner}
              ORDER BY own IS NULL`.pipe(Effect.flatMap(decodeRows), Effect.orDie)
            // Opening photos is free only so many times a month.
            if (known.length === 0) return null
            const made = yield* fingerprint(jpeg)
            const same = made && known.find((each) => isSamePhoto(each.fingerprint, made))
            return same ? { own: same.own } : null
          }),
        })
      }),
    )
}
