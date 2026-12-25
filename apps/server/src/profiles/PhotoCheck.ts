import type { PhotoState } from "@tact/api"
import { WhoLooks } from "@tact/api/moderation"
import type { RuntimeContext } from "alchemy/RuntimeContext"
import { Context, Effect, Layer, Schema } from "effect"
import { SqlClient } from "effect/sql"
import type { AiAnswer, AiLook } from "./aiLook.ts"

export type Verdict = Extract<PhotoState, "checking" | "shown" | "blurred" | "refused">

type Ai = AiLook<RuntimeContext>

const decodeSettings = Schema.decodeUnknownEffect(Schema.Array(Schema.Struct({ value: WhoLooks })))

/**
 * Looks at a photo or video before anyone else sees it. "checking" means that it can't
 * tell. Then it stays hidden, and waits for a moderator.
 */
export class PhotoCheck extends Context.Service<
  PhotoCheck,
  {
    readonly look: (jpeg: Uint8Array) => Effect.Effect<Verdict>
    readonly watch: (mp4: Uint8Array, seconds: number) => Effect.Effect<Verdict>
    /** Only on a test server, where moderators choose who looks. */
    readonly standIn: {
      readonly get: Effect.Effect<WhoLooks>
      readonly set: (who: WhoLooks) => Effect.Effect<void>
      /** To find out how well the AI judges. It changes nothing. Null without an AI. */
      readonly ai: {
        readonly look: (jpeg: Uint8Array) => Effect.Effect<AiAnswer, unknown>
        readonly watch: (mp4: Uint8Array, seconds: number) => Effect.Effect<AiAnswer, unknown>
      } | null
    } | null
  }
>()("@tact/server/PhotoCheck") {
  /** Moderators look at everything. What a server does without a setting. */
  static readonly none = Layer.succeed(PhotoCheck, {
    look: () => Effect.succeed("checking"),
    watch: () => Effect.succeed("checking"),
    standIn: null,
  })

  /** The AI decides clear cases, and moderators get the rest. */
  static readonly withAi = (ai: Ai) =>
    Layer.effect(
      PhotoCheck,
      Effect.map(ready(ai), ({ look, watch }) =>
        PhotoCheck.of({
          look: (jpeg) => verdictOf(look(jpeg)),
          watch: (mp4, seconds) => verdictOf(watch(mp4, seconds)),
          standIn: null,
        }),
      ),
    )

  /**
   * Stands in for the real check. It lets everything through without looking, so it must stay
   * off where real people are. To try the rest, moderators can switch to the AI, if there is
   * one, or to looking themselves.
   */
  static readonly standIn = (cloudAi: Ai | null) =>
    Layer.effect(
      PhotoCheck,
      Effect.gen(function* () {
        const sql = yield* SqlClient.SqlClient
        const ai = cloudAi === null ? null : yield* ready(cloudAi)
        const get = sql`SELECT value FROM test_settings WHERE name = 'whoLooks'`.pipe(
          Effect.flatMap(decodeSettings),
          Effect.map(([setting]): WhoLooks => setting?.value ?? "nobody"),
          Effect.orDie,
        )
        const verdict = (
          askAi: (from: NonNullable<typeof ai>) => Effect.Effect<AiAnswer, unknown>,
        ) =>
          Effect.flatMap(get, (who): Effect.Effect<Verdict> => {
            if (who === "nobody") return Effect.succeed("shown")
            return who === "ai" && ai !== null ? verdictOf(askAi(ai)) : Effect.succeed("checking")
          })
        return PhotoCheck.of({
          look: (jpeg) => verdict(({ look }) => look(jpeg)),
          watch: (mp4, seconds) => verdict(({ watch }) => watch(mp4, seconds)),
          standIn: {
            get,
            set: (who) =>
              sql`INSERT INTO test_settings (name, value) VALUES ('whoLooks', ${who})
                  ON CONFLICT (name) DO UPDATE SET value = excluded.value`.pipe(
                Effect.asVoid,
                Effect.orDie,
              ),
            ai,
          },
        })
      }),
    )
}

/** The AI can only be reached while the server answers someone. */
const ready = ({ look, watch }: Ai) =>
  Effect.map(Effect.context<RuntimeContext>(), (runtime) => ({
    look: (jpeg: Uint8Array) => Effect.provideContext(look(jpeg), runtime),
    watch: (mp4: Uint8Array, seconds: number) =>
      Effect.provideContext(watch(mp4, seconds), runtime),
  }))

const verdictOf = (answer: Effect.Effect<AiAnswer, unknown>) =>
  Effect.orDie(Effect.map(answer, ({ verdict }): Verdict => verdict))

/** A check that fails or takes too long can't tell, so a moderator has to look. */
export const orUnsure = (verdict: Effect.Effect<Verdict>) =>
  verdict.pipe(
    Effect.timeout("20 seconds"),
    Effect.catchCause((cause) =>
      Effect.as(Effect.logError("A photo was not checked", cause), "checking" as const),
    ),
  )
