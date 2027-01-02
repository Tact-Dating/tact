import { AppError } from "@tact/api"
import type { SeenError } from "@tact/api/moderation"
import { Clock, Context, Duration, Effect, Layer, Schema } from "effect"
import { SqlClient } from "effect/sql"

/** The privacy policy says it too. */
export const APP_ERRORS_STAY = Duration.days(90)

/** From everyone together. Anyone can send them, so this is all that somebody could fill up. */
export const APP_ERRORS_A_DAY = 1000

const MOST_SHOWN = 200
const DAY = Duration.toMillis(Duration.days(1))

const ErrorJson = Schema.fromJsonString(AppError)
const encode = Schema.encodeEffect(ErrorJson)
const decodeDays = Schema.decodeUnknownEffect(Schema.Array(Schema.Struct({ errors: Schema.Int })))
const decodeSeen = Schema.decodeUnknownEffect(
  Schema.Array(
    Schema.Struct({
      id: Schema.String,
      times: Schema.Int,
      first: Schema.Int,
      last: Schema.Int,
      error: ErrorJson,
    }),
  ),
)

const today = Effect.map(Clock.currentTimeMillis, (now) => Math.floor(now / DAY))

/** The same for the same error, whatever screen and system it happened on. */
const idOf = ({ screen: _, system: __, ...same }: AppError) =>
  Effect.promise(async () => {
    const text = new TextEncoder().encode(JSON.stringify(Object.entries(same).sort()))
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", text))
    return Array.from(hash.slice(0, 8), (byte) => byte.toString(16).padStart(2, "0")).join("")
  })

/** What went wrong on people's phones. Nobody knows on whose. */
export class AppErrors extends Context.Service<
  AppErrors,
  {
    /** Does nothing more once a day is full. */
    readonly add: (errors: ReadonlyArray<AppError>) => Effect.Effect<void>
    /** The newest first. */
    readonly all: Effect.Effect<ReadonlyArray<SeenError>>
    readonly cleanUp: Effect.Effect<void>
  }
>()("@tact/server/AppErrors") {
  static readonly layer = Layer.effect(
    AppErrors,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      return AppErrors.of({
        add: Effect.fn("AppErrors.add")(function* (errors) {
          if (errors.length === 0) return
          const day = yield* today
          const [before] = yield* sql`SELECT errors FROM app_error_days WHERE day = ${day}`.pipe(
            Effect.flatMap(decodeDays),
          )
          if ((before?.errors ?? 0) + errors.length > APP_ERRORS_A_DAY) {
            return yield* Effect.logWarning("Too many errors from apps today")
          }
          yield* sql`
            INSERT INTO app_error_days (day, errors) VALUES (${day}, ${errors.length})
            ON CONFLICT (day) DO UPDATE SET errors = errors + excluded.errors`
          for (const error of errors) {
            yield* sql`
              INSERT INTO app_errors (id, day, times, error)
              VALUES (${yield* idOf(error)}, ${day}, 1, ${yield* encode(error)})
              ON CONFLICT (id, day) DO UPDATE SET times = times + 1, error = excluded.error`
          }
        }, Effect.orDie),
        // With MAX, SQLite takes `error` from the row of the last day.
        all: sql`
          SELECT id, SUM(times) AS times, MAX(day) AS last, error,
            (SELECT MIN(day) FROM app_errors AS early WHERE early.id = app_errors.id) AS first
          FROM app_errors GROUP BY id ORDER BY last DESC, times DESC LIMIT ${MOST_SHOWN}`.pipe(
          Effect.flatMap(decodeSeen),
          Effect.map((seen) =>
            seen.map(({ first, last, ...rest }) => ({
              ...rest,
              first: first * DAY,
              last: last * DAY,
            })),
          ),
          Effect.orDie,
          Effect.withSpan("AppErrors.all"),
        ),
        cleanUp: Effect.gen(function* () {
          const before = (yield* today) - Duration.toDays(APP_ERRORS_STAY)
          yield* sql`DELETE FROM app_errors WHERE day <= ${before}`
          yield* sql`DELETE FROM app_error_days WHERE day <= ${before}`
        }).pipe(Effect.orDie, Effect.withSpan("AppErrors.cleanUp")),
      })
    }),
  )
}
