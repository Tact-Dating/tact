import * as Cloudflare from "@alchemy.run/cloudflare"
import type { ReadWriteBucketClient } from "@alchemy.run/cloudflare/R2"
import type { RuntimeContext } from "alchemy/RuntimeContext"
import { Context, Effect, Layer } from "effect"
import { readFile } from "../Files.ts"
import { protectInProduction } from "../production.ts"
import { REGION } from "../region.ts"

/** Copies of ended chats, apart from everything the app shows. The region can't be changed later. */
export const CopyBucket = Cloudflare.R2.Bucket("chat-copies", { jurisdiction: REGION }).pipe(
  protectInProduction,
)

/** The encrypted files of the copies. Names are sorted. */
export class CopyFiles extends Context.Service<
  CopyFiles,
  {
    readonly put: (name: string, bytes: Uint8Array) => Effect.Effect<void>
    readonly get: (name: string) => Effect.Effect<Uint8Array<ArrayBuffer> | null>
    readonly list: (folder: string) => Effect.Effect<ReadonlyArray<string>>
    /** The folders directly in this one. All names of folders end with a slash. */
    readonly foldersIn: (folder: string) => Effect.Effect<ReadonlyArray<string>>
    readonly removeAll: (folder: string) => Effect.Effect<void>
  }
>()("@tact/server/CopyFiles") {
  static readonly layer = (bucket: ReadWriteBucketClient) =>
    Layer.effect(
      CopyFiles,
      Effect.gen(function* () {
        const runtime = yield* Effect.context<RuntimeContext>()
        const run = <A, E>(work: Effect.Effect<A, E, RuntimeContext>) =>
          work.pipe(Effect.timeout("20 seconds"), Effect.orDie, Effect.provideContext(runtime))

        const listAll = Effect.fnUntraced(function* (prefix: string, delimiter?: string) {
          const files: Array<string> = []
          const folders: Array<string> = []
          let cursor: string | undefined
          do {
            const found = yield* bucket.list({
              prefix,
              ...(delimiter && { delimiter }),
              ...(cursor && { cursor }),
            })
            files.push(...found.objects.map(({ key }) => key))
            folders.push(...found.delimitedPrefixes)
            cursor = found.truncated ? found.cursor : undefined
          } while (cursor !== undefined)
          return { files, folders }
        })

        return CopyFiles.of({
          put: (name, bytes) => run(Effect.asVoid(bucket.put(name, bytes))),
          get: (name) => run(readFile(bucket, name)),
          list: (folder) => run(Effect.map(listAll(folder), ({ files }) => files)),
          foldersIn: (folder) => run(Effect.map(listAll(folder, "/"), ({ folders }) => folders)),
          removeAll: (folder) =>
            run(
              Effect.gen(function* () {
                const { files } = yield* listAll(folder)
                // As many as can be deleted at once.
                for (let at = 0; at < files.length; at += 1000) {
                  yield* bucket.delete(files.slice(at, at + 1000))
                }
              }),
            ),
        })
      }),
    )
}
