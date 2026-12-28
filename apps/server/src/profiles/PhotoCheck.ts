import type { PhotoState } from "@tact/api"
import type { RuntimeContext } from "alchemy/RuntimeContext"
import { Context, Effect, Layer } from "effect"
import { SqlClient } from "effect/sql"
import { type AiOpinions, aiOpinions } from "./AiOpinions.ts"
import type { AiAnswer, AiLook } from "./aiLook.ts"

export type Verdict = Extract<PhotoState, "checking" | "shown" | "blurred" | "refused">

type Ai = AiLook<RuntimeContext>

/**
 * Looks at a photo or video before anyone else sees it. "checking" means that it can't
 * tell. Then it stays hidden, and waits for a moderator.
 */
export class PhotoCheck extends Context.Service<
  PhotoCheck,
  {
    readonly look: (id: string, jpeg: Uint8Array) => Effect.Effect<Verdict>
    readonly watch: (id: string, mp4: Uint8Array, seconds: number) => Effect.Effect<Verdict>
    /** Only on a test server. */
    readonly standIn: {
      /** To find out how well the AI judges. It changes nothing. Null without an AI. */
      readonly ai: {
        readonly look: (jpeg: Uint8Array) => Effect.Effect<AiAnswer, unknown>
        readonly watch: (mp4: Uint8Array, seconds: number) => Effect.Effect<AiAnswer, unknown>
      } | null
      readonly opinions: Pick<AiOpinions, "compare" | "results">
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
          look: (_, jpeg) => verdictOf(look(jpeg)),
          watch: (_, mp4, seconds) => verdictOf(watch(mp4, seconds)),
          standIn: null,
        }),
      ),
    )

  /**
   * Stands in for the real check, so it must stay off where real people are. The AI decides if
   * there is one, and otherwise everything gets through. What it decides is written down, so
   * that moderators can compare.
   */
  static readonly standIn = (cloudAi: Ai | null) =>
    Layer.effect(
      PhotoCheck,
      Effect.gen(function* () {
        const opinions = aiOpinions(yield* SqlClient.SqlClient)
        const ai = cloudAi === null ? null : yield* ready(cloudAi)
        const verdict = (
          id: string,
          isVideo: boolean,
          askAi: (from: NonNullable<typeof ai>) => Effect.Effect<AiAnswer, unknown>,
        ): Effect.Effect<Verdict> =>
          ai === null ? Effect.succeed("shown") : opinions.note(id, isVideo, askAi(ai))
        return PhotoCheck.of({
          look: (id, jpeg) => verdict(id, false, ({ look }) => look(jpeg)),
          watch: (id, mp4, seconds) => verdict(id, true, ({ watch }) => watch(mp4, seconds)),
          standIn: { ai, opinions },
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
