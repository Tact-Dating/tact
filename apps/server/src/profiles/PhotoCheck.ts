import type { PhotoState } from "@tact/api"
import { Context, Effect, Layer, Schema } from "effect"
import { SqlClient } from "effect/sql"

export type Verdict = Extract<PhotoState, "checking" | "shown" | "blurred" | "refused">

const decodeSettings = Schema.decodeUnknownEffect(
  Schema.Array(Schema.Struct({ value: Schema.String })),
)

/**
 * Looks at a photo or video before anyone else sees it. "checking" means that it can't
 * tell. Then it stays hidden, and waits for a moderator.
 */
export class PhotoCheck extends Context.Service<
  PhotoCheck,
  {
    readonly look: (jpeg: Uint8Array) => Effect.Effect<Verdict>
    readonly watch: (mp4: Uint8Array) => Effect.Effect<Verdict>
    /** Only in a stand-in: whether moderators look at everything, or nobody at anything. */
    readonly byHand: {
      readonly get: Effect.Effect<boolean>
      readonly set: (byHand: boolean) => Effect.Effect<void>
    } | null
  }
>()("@tact/server/PhotoCheck") {
  /** Moderators look at everything. What a server does without a setting. */
  static readonly none = Layer.succeed(PhotoCheck, {
    look: () => Effect.succeed("checking"),
    watch: () => Effect.succeed("checking"),
    byHand: null,
  })

  /**
   * Stands in for the real check, which costs money. It lets everything through
   * without looking, so it must stay off where real people are. Moderators can
   * switch to looking themselves, to try that.
   */
  static readonly standIn = Layer.effect(
    PhotoCheck,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      const get = sql`SELECT value FROM test_settings WHERE name = 'photosByHand'`.pipe(
        Effect.flatMap(decodeSettings),
        Effect.map(([setting]) => setting?.value === "yes"),
        Effect.orDie,
      )
      const verdict = Effect.map(get, (byHand): Verdict => (byHand ? "checking" : "shown"))
      return PhotoCheck.of({
        look: () => verdict,
        watch: () => verdict,
        byHand: {
          get,
          set: (byHand) =>
            sql`INSERT INTO test_settings (name, value)
                VALUES ('photosByHand', ${byHand ? "yes" : "no"})
                ON CONFLICT (name) DO UPDATE SET value = excluded.value`.pipe(
              Effect.asVoid,
              Effect.orDie,
            ),
        },
      })
    }),
  )
}

/** A check that fails or takes too long can't tell, so a moderator has to look. */
export const orUnsure = (verdict: Effect.Effect<Verdict>) =>
  verdict.pipe(
    Effect.timeout("20 seconds"),
    Effect.catchCause((cause) =>
      Effect.as(Effect.logError("A photo was not checked", cause), "checking" as const),
    ),
  )
