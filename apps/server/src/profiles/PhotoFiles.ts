import type { PhotoId, ReportId, UserId } from "@tact/api"
import type { RuntimeContext } from "alchemy/RuntimeContext"
import { Context, Effect, Layer } from "effect"

/** A row in a Durable Object can hold two million bytes. */
export const VIDEO_PART = 1_000_000

/** Whose pictures they are. A report has its own copies, which outlive the account. */
export type FileOwner = UserId | ReportId

/**
 * Where the pictures are. Only this and TactPhotos would change to keep them
 * somewhere else, like in Cloudflare's R2.
 */
export class PhotoFiles extends Context.Service<
  PhotoFiles,
  {
    /**
     * What is stored stays, so that nobody can swap a picture that was already looked at.
     * False when that is something else than this.
     */
    readonly put: (owner: FileOwner, id: PhotoId, jpeg: Uint8Array) => Effect.Effect<boolean>
    readonly get: (owner: FileOwner, id: PhotoId) => Effect.Effect<Uint8Array | null>
    /** Like `put`. */
    readonly putVideo: (owner: FileOwner, id: PhotoId, mp4: Uint8Array) => Effect.Effect<boolean>
    /** A video is stored in parts of VIDEO_PART bytes. The last one is shorter. */
    readonly getVideoPart: (
      owner: FileOwner,
      id: PhotoId,
      part: number,
    ) => Effect.Effect<Uint8Array | null>
    readonly remove: (owner: FileOwner, ids: ReadonlyArray<PhotoId>) => Effect.Effect<void>
  }
>()("@tact/server/PhotoFiles") {
  static readonly layer = <E>(
    of: (owner: FileOwner) => {
      readonly put: (id: PhotoId, jpeg: Uint8Array) => Effect.Effect<boolean, E, RuntimeContext>
      readonly get: (id: PhotoId) => Effect.Effect<Uint8Array | null, E, RuntimeContext>
      readonly putVideoPart: (
        id: PhotoId,
        part: number,
        bytes: Uint8Array,
      ) => Effect.Effect<boolean, E, RuntimeContext>
      readonly getVideoPart: (
        id: PhotoId,
        part: number,
      ) => Effect.Effect<Uint8Array | null, E, RuntimeContext>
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
          putVideo: (owner, id, mp4) =>
            Effect.forEach(
              Array.from({ length: Math.ceil(mp4.length / VIDEO_PART) }, (_, part) => part),
              (part) =>
                run(
                  of(owner).putVideoPart(
                    id,
                    part,
                    // A copy, or the whole video would travel each time.
                    mp4.slice(part * VIDEO_PART, (part + 1) * VIDEO_PART),
                  ),
                ),
            ).pipe(Effect.map((parts) => parts.every((isStored) => isStored))),
          getVideoPart: (owner, id, part) => run(of(owner).getVideoPart(id, part)),
          remove: (owner, ids) => run(of(owner).remove(ids)),
        })
      }),
    )
}
