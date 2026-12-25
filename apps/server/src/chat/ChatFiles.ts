import type { ReadWriteBucketClient } from "@alchemy.run/cloudflare/R2"
import type { ChatId, MessageId } from "@tact/api"
import type { RuntimeContext } from "alchemy/RuntimeContext"
import { Context, Effect, Layer } from "effect"
import { type Part, readFile } from "../Files.ts"

const folderOf = (chat: ChatId) => `chats/${chat}/`

/** Where the photos, voice messages and round videos of chats are. */
export class ChatFiles extends Context.Service<
  ChatFiles,
  {
    readonly put: (chat: ChatId, id: MessageId, bytes: Uint8Array) => Effect.Effect<void>
    readonly get: (chat: ChatId, id: MessageId, part?: Part) => Effect.Effect<Uint8Array | null>
    readonly remove: (chat: ChatId, id: MessageId) => Effect.Effect<void>
    /** Also what a chat doesn't know of, because it stopped before it wrote the message down. */
    readonly removeAll: (chat: ChatId) => Effect.Effect<void>
  }
>()("@tact/server/ChatFiles") {
  static readonly layer = (bucket: ReadWriteBucketClient) =>
    Layer.effect(
      ChatFiles,
      Effect.gen(function* () {
        const runtime = yield* Effect.context<RuntimeContext>()
        const run = <A, E>(work: Effect.Effect<A, E, RuntimeContext>) =>
          work.pipe(Effect.timeout("20 seconds"), Effect.orDie, Effect.provideContext(runtime))
        return ChatFiles.of({
          put: (chat, id, bytes) => run(Effect.asVoid(bucket.put(folderOf(chat) + id, bytes))),
          get: (chat, id, part) => run(readFile(bucket, folderOf(chat) + id, part)),
          remove: (chat, id) => run(bucket.delete(folderOf(chat) + id)),
          removeAll: (chat) =>
            run(
              Effect.gen(function* () {
                while (true) {
                  // As many as can be deleted at once.
                  const found = yield* bucket.list({ prefix: folderOf(chat), limit: 1000 })
                  if (found.objects.length > 0) {
                    yield* bucket.delete(found.objects.map(({ key }) => key))
                  }
                  if (!found.truncated) return
                }
              }),
            ),
        })
      }),
    )
}
