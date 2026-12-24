import type { PhotoState } from "@tact/api"
import { Context, Effect, Layer } from "effect"

type Verdict = Extract<PhotoState, "checking" | "shown" | "blurred" | "refused">

/**
 * Looks at a photo or video before anyone else sees it. "checking" means that it can't
 * tell yet, and it stays hidden.
 */
export class PhotoCheck extends Context.Service<
  PhotoCheck,
  {
    readonly look: (jpeg: Uint8Array) => Effect.Effect<Verdict>
    readonly watch: (mp4: Uint8Array) => Effect.Effect<Verdict>
  }
>()("@tact/server/PhotoCheck") {
  /** Nothing checks them, so none is ever shown. What a server does without a setting. */
  static readonly none = Layer.succeed(PhotoCheck, {
    look: () => Effect.succeed("checking"),
    watch: () => Effect.succeed("checking"),
  })

  /**
   * Stands in for the real check, which costs money. It lets everything through
   * without looking, so it must stay off where real people are.
   */
  static readonly standIn = Layer.succeed(PhotoCheck, {
    look: () => Effect.succeed("shown"),
    watch: () => Effect.succeed("shown"),
  })
}
