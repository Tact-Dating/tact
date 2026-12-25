import type { ReadWriteBucketClient } from "@alchemy.run/cloudflare/R2"
import type { PhotoId, ReportId, UserId } from "@tact/api"
import type { RuntimeContext } from "alchemy/RuntimeContext"
import { Context, Effect, Layer } from "effect"
import { readFile } from "../Files.ts"

/** The server loads and sends a video in parts of so many bytes, so that it never holds all of it. */
export const VIDEO_PART = 1_000_000

/** Whose pictures they are. A report has its own copies, which outlive the account. */
export type FileOwner = UserId | ReportId

const keyOf = (owner: FileOwner, id: PhotoId) => `photos/${owner}/${id}`

const isSame = (a: Uint8Array, b: Uint8Array) =>
  a.length === b.length && a.every((byte, at) => byte === b[at])

/** Where the pictures and videos of profiles are, and the copies of them in reports. */
export class PhotoFiles extends Context.Service<
  PhotoFiles,
  {
    /**
     * What is stored stays, so that nobody can swap a picture that was already looked at.
     * False when that is something else than this.
     */
    readonly put: (owner: FileOwner, id: PhotoId, jpeg: Uint8Array) => Effect.Effect<boolean>
    readonly get: (owner: FileOwner, id: PhotoId) => Effect.Effect<Uint8Array | null>
    /** Whether the file of a photo or video is there, without loading it. */
    readonly has: (owner: FileOwner, id: PhotoId) => Effect.Effect<boolean>
    /** Like `put`. */
    readonly putVideo: (owner: FileOwner, id: PhotoId, mp4: Uint8Array) => Effect.Effect<boolean>
    /** Only for parts that the video has. The last one is shorter than VIDEO_PART bytes. */
    readonly getVideoPart: (
      owner: FileOwner,
      id: PhotoId,
      part: number,
    ) => Effect.Effect<Uint8Array | null>
    readonly remove: (owner: FileOwner, ids: ReadonlyArray<PhotoId>) => Effect.Effect<void>
  }
>()("@tact/server/PhotoFiles") {
  static readonly layer = (bucket: ReadWriteBucketClient) =>
    Layer.effect(
      PhotoFiles,
      Effect.gen(function* () {
        const runtime = yield* Effect.context<RuntimeContext>()
        const run = <A, Err>(work: Effect.Effect<A, Err, RuntimeContext>) =>
          work.pipe(Effect.timeout("20 seconds"), Effect.orDie, Effect.provideContext(runtime))

        const read = (key: string, at?: number) =>
          readFile(bucket, key, at === undefined ? undefined : { at, size: VIDEO_PART })

        const store = Effect.fnUntraced(function* (key: string, bytes: Uint8Array) {
          const onlyIf = { etagDoesNotMatch: "*" }
          if ((yield* bucket.put(key, bytes, { onlyIf })) !== null) return true
          const stored = yield* read(key)
          return stored !== null && isSame(stored, bytes)
        })

        return PhotoFiles.of({
          put: (owner, id, jpeg) => run(store(keyOf(owner, id), jpeg)),
          get: (owner, id) => run(read(keyOf(owner, id))),
          has: (owner, id) =>
            run(Effect.map(bucket.head(keyOf(owner, id)), (file) => file !== null)),
          putVideo: (owner, id, mp4) => run(store(keyOf(owner, id), mp4)),
          getVideoPart: (owner, id, part) => run(read(keyOf(owner, id), part)),
          remove: (owner, ids) => run(bucket.delete(ids.map((id) => keyOf(owner, id)))),
        })
      }),
    )
}
