import {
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

/**
 * Begins each face check and takes its result once. The check itself runs on the phone, so a
 * changed app can still lie. That ends when Apple and Google sign the code, see the README.
 */
export class FaceChecks extends Context.Service<
  FaceChecks,
  {
    readonly start: (me: Me) => Effect.Effect<FaceCheckStart>
    readonly finish: (me: Me, result: FaceCheckResult) => Effect.Effect<Me, FaceCheckExpired>
    /** Deletes the codes that don't work any more. */
    readonly cleanUp: Effect.Effect<void>
  }
>()("@tact/server/FaceChecks") {
  /** `withoutCode` believes apps that send none. It must be off where real people are. */
  static readonly layer = ({ withoutCode }: { readonly withoutCode: boolean }) =>
    Layer.effect(
      FaceChecks,
      Effect.gen(function* () {
        const sql = yield* SqlClient.SqlClient
        const accounts = yield* Accounts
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
              return withoutCode
                ? yield* accounts.passFaceCheck(me, result)
                : yield* new FaceCheckExpired()
            }
            const now = yield* Clock.currentTimeMillis
            const used = yield* sql`
              DELETE FROM face_check_starts WHERE user_id = ${me.id} AND code = ${result.code}
                AND started_at > ${now - Duration.toMillis(CODE_WORKS_FOR)}
                AND started_at <= ${now - Duration.toMillis(SHORTEST_CHECK)}
              RETURNING user_id`.pipe(Effect.orDie)
            if (used.length > 0) return yield* accounts.passFaceCheck(me, result)
            // The first answer may have got lost on its way to the phone. Nothing changes.
            if (me.faceCheck.state === "passed") return me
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
