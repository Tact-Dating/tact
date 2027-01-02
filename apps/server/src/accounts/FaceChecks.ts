import {
  type AppProof,
  FaceCheckExpired,
  type FaceCheckResult,
  type FaceCheckStart,
  type Me,
  MOVES,
  MOVES_IN_A_CHECK,
  type Move,
} from "@tact/api"
import { Clock, Context, Duration, Effect, Layer } from "effect"
import { SqlClient } from "effect/sql"
import { Accounts } from "./Accounts.ts"
import { checkAppAttest, type OurApps, sha256 } from "./appAttest.ts"

/** Nobody follows all the moves faster than this. */
export const SHORTEST_CHECK = Duration.seconds(2)
/** Long enough to try again when the internet is gone at the end. */
export const CODE_WORKS_FOR = Duration.hours(1)

const random = () => {
  const [number = 0] = crypto.getRandomValues(new Uint32Array(1))
  return number / 2 ** 32
}

/** Different moves in a different order on each try. */
export const pickMoves = (): ReadonlyArray<Move> => {
  const left: Array<Move> = [...MOVES]
  return Array.from(
    { length: MOVES_IN_A_CHECK },
    () => left.splice(Math.floor(random() * left.length), 1)[0] as Move,
  )
}

export interface FaceCheckRules {
  /** Believes apps that send no code. It must be off where real people are. */
  readonly withoutCode: boolean
  /** Whose proof counts. Without any, proofs are not looked at. */
  readonly ourApps: OurApps
  /** Refuses checks without a proof. Android phones have none yet, so they can't pass then. */
  readonly proofNeeded: boolean
}

/**
 * Begins each face check and takes its result once. The check itself runs on the phone, so a
 * changed app can lie, unless Apple's proof is needed. See "Face check" in the README.
 */
export class FaceChecks extends Context.Service<
  FaceChecks,
  {
    readonly start: (me: Me) => Effect.Effect<FaceCheckStart>
    readonly finish: (me: Me, result: FaceCheckResult) => Effect.Effect<Me, FaceCheckExpired>
    /**
     * Uses up the code of a look into the camera that is no face check, and says what is known
     * about the app. `signed` is what Apple's proof has to be for.
     */
    readonly useCode: (
      me: Me,
      look: { readonly code: string; readonly proof?: AppProof },
      signed: string,
    ) => Effect.Effect<string | null, FaceCheckExpired>
    /** Deletes the codes that don't work any more. */
    readonly cleanUp: Effect.Effect<void>
  }
>()("@tact/server/FaceChecks") {
  static readonly layer = ({ withoutCode, ourApps, proofNeeded }: FaceCheckRules) =>
    Layer.effect(
      FaceChecks,
      Effect.gen(function* () {
        const sql = yield* SqlClient.SqlClient
        const accounts = yield* Accounts

        /** "AppAttest", or why there is no proof. Null when we don't look. */
        const proven = Effect.fn("FaceChecks.proven")(function* (
          signed: string,
          proof: AppProof | undefined,
        ) {
          if (ourApps.ids.length === 0) return null
          if (proof === undefined) return "not sent"
          if (proof._tag === "None") return proof.why
          const now = yield* Clock.currentTimeMillis
          return yield* Effect.try(() => checkAppAttest(proof, sha256(signed), ourApps, now)).pipe(
            Effect.as("AppAttest"),
            Effect.catch(({ cause }) =>
              Effect.as(
                Effect.logWarning("The proof of an app doesn't hold", cause),
                `doesn't hold: ${cause instanceof Error ? cause.message : "unreadable"}`,
              ),
            ),
          )
        })

        /** False when it isn't the code of the last try, or not any more. */
        const takeCode = Effect.fnUntraced(function* (me: Me, code: string) {
          const now = yield* Clock.currentTimeMillis
          const used = yield* sql`
            DELETE FROM face_check_starts WHERE user_id = ${me.id} AND code = ${code}
              AND started_at > ${now - Duration.toMillis(CODE_WORKS_FOR)}
              AND started_at <= ${now - Duration.toMillis(SHORTEST_CHECK)}
            RETURNING user_id`.pipe(Effect.orDie)
          return used.length > 0
        })
        const provenEnough = Effect.fnUntraced(function* (
          signed: string,
          proof: AppProof | undefined,
        ) {
          const appProof = yield* proven(signed, proof)
          if (proofNeeded && appProof !== "AppAttest") return yield* new FaceCheckExpired()
          return appProof
        })

        return FaceChecks.of({
          start: Effect.fn("FaceChecks.start")(function* (me) {
            const now = yield* Clock.currentTimeMillis
            const code = crypto.randomUUID()
            yield* sql`
              INSERT INTO face_check_starts (user_id, code, started_at)
              VALUES (${me.id}, ${code}, ${now})
              ON CONFLICT (user_id) DO UPDATE SET code = excluded.code,
                started_at = excluded.started_at`.pipe(Effect.orDie)
            return { code, moves: pickMoves() }
          }),
          finish: Effect.fn("FaceChecks.finish")(function* (me, result) {
            if (result.code === undefined) {
              return withoutCode && !proofNeeded
                ? yield* accounts.passFaceCheck(me, result)
                : yield* new FaceCheckExpired()
            }
            if (yield* takeCode(me, result.code)) {
              const appProof = yield* provenEnough(result.code, result.proof)
              return yield* accounts.passFaceCheck(me, result, appProof)
            }
            // The first answer may have got lost on its way to the phone. Nothing changes.
            if (me.faceCheck.state === "passed") return me
            return yield* new FaceCheckExpired()
          }),
          useCode: Effect.fn("FaceChecks.useCode")(function* (me, { code, proof }, signed) {
            if (yield* takeCode(me, code)) return yield* provenEnough(signed, proof)
            return yield* new FaceCheckExpired()
          }),
          cleanUp: Effect.gen(function* () {
            const before = (yield* Clock.currentTimeMillis) - Duration.toMillis(CODE_WORKS_FOR)
            yield* sql`DELETE FROM face_check_starts WHERE started_at <= ${before}`
          }).pipe(Effect.orDie, Effect.withSpan("FaceChecks.cleanUp")),
        })
      }),
    )
}
