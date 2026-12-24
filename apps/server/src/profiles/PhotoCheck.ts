import type { PhotoState } from "@tact/api"
import { Context, Effect, Layer } from "effect"

/**
 * Looks at a photo before anyone else sees it. "checking" means that it can't
 * tell yet, and the photo stays hidden.
 */
export class PhotoCheck extends Context.Service<
  PhotoCheck,
  {
    readonly look: (
      jpeg: Uint8Array,
    ) => Effect.Effect<Extract<PhotoState, "checking" | "shown" | "blurred" | "refused">>
  }
>()("@tact/server/PhotoCheck") {
  /** Nothing checks photos, so none is ever shown. What a server does without a setting. */
  static readonly none = Layer.succeed(PhotoCheck, { look: () => Effect.succeed("checking") })

  /**
   * Stands in for the real check, which costs money. It lets every photo through
   * without looking, so it must stay off where real people are.
   */
  static readonly standIn = Layer.succeed(PhotoCheck, { look: () => Effect.succeed("shown") })
}
