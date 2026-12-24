import type { PhotoId, UserId } from "@tact/api"
import type { RuntimeContext } from "alchemy/RuntimeContext"
import { Context, Effect, Layer } from "effect"

/**
 * Where the pictures are. Only this and TactPhotos would change to keep them
 * somewhere else, like in Cloudflare's R2.
 */
export class PhotoFiles extends Context.Service<
  PhotoFiles,
  {
    readonly put: (owner: UserId, id: PhotoId, jpeg: Uint8Array) => Effect.Effect<void>
    readonly get: (owner: UserId, id: PhotoId) => Effect.Effect<Uint8Array | null>
    readonly remove: (owner: UserId, ids: ReadonlyArray<PhotoId>) => Effect.Effect<void>
  }
>()("@tact/server/PhotoFiles") {
  static readonly layer = <E>(
    of: (owner: UserId) => {
      readonly put: (id: PhotoId, jpeg: Uint8Array) => Effect.Effect<void, E, RuntimeContext>
      readonly get: (id: PhotoId) => Effect.Effect<Uint8Array | null, E, RuntimeContext>
      readonly remove: (ids: ReadonlyArray<PhotoId>) => Effect.Effect<void, E, RuntimeContext>
    },
  ) =>
    Layer.effect(
      PhotoFiles,
      Effect.gen(function* () {
        const runtime = yield* Effect.context<RuntimeContext>()
        const run = <A>(work: Effect.Effect<A, E, RuntimeContext>) =>
          work.pipe(Effect.timeout("20 seconds"), Effect.orDie, Effect.provideContext(runtime))
        return PhotoFiles.of({
          put: (owner, id, jpeg) => run(of(owner).put(id, jpeg)),
          get: (owner, id) => run(of(owner).get(id)),
          remove: (owner, ids) => run(of(owner).remove(ids)),
        })
      }),
    )
}
