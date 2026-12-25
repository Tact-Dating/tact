import * as Cloudflare from "@alchemy.run/cloudflare"
import type { MediaBinding } from "@cloudflare/workers-types"
import * as Binding from "alchemy/Binding"
import type { RuntimeContext } from "alchemy/RuntimeContext"
import { Data, Effect } from "effect"
import { aiLook } from "./aiLook.ts"

const MODEL = "@cf/google/gemma-4-26b-a4b-it"

/** Wide enough to see what somebody wears. */
const STILL_WIDTH = 540

class NoStill extends Data.TaggedError("NoStill")<{ readonly cause: unknown }> {}

/** Cloudflare's tool that cuts pictures out of videos. Alchemy has no binding for it yet. */
const media = Effect.gen(function* () {
  const env = yield* Cloudflare.Workers.WorkerEnvironment
  if (!globalThis.__ALCHEMY_RUNTIME__) {
    const host = yield* Binding.Host
    if (Cloudflare.Workers.isWorker(host)) {
      yield* host.bind("MEDIA", { bindings: [{ type: "media", name: "MEDIA" }] })
    }
  }
  // Only there while the server answers someone, so it can't be read earlier.
  return () => (env as { readonly MEDIA: MediaBinding }).MEDIA
})

/** Node and Cloudflare describe the same stream in different words. */
const streamOf = (bytes: Uint8Array) =>
  new Blob([bytes as Uint8Array<ArrayBuffer>]).stream() as unknown as Parameters<
    MediaBinding["input"]
  >[0]

/**
 * Cloudflare's own AI, which costs nothing up to a daily limit. After that it fails until the
 * next day on the free plan. It may run outside the EU. Cloudflare says that it neither keeps
 * the pictures nor learns from them.
 */
export const cloudflareAi = Effect.gen(function* () {
  const ai = yield* Cloudflare.Workers.AI()
  const cutter = yield* media
  return aiLook<RuntimeContext>({
    ask: ({ text, jpegs }) =>
      ai
        .run(MODEL, {
          messages: [
            {
              role: "user",
              content: [
                ...jpegs.map((jpeg) => ({
                  type: "image_url" as const,
                  image_url: {
                    url: `data:image/jpeg;base64,${Buffer.from(jpeg).toString("base64")}`,
                  },
                })),
                { type: "text", text },
              ],
            },
          ],
          chat_template_kwargs: { enable_thinking: false },
          temperature: 0,
          max_completion_tokens: 10,
        })
        .pipe(
          Effect.map(({ choices, usage }) => ({
            text: choices[0]?.message.content ?? "",
            tokens: usage?.total_tokens ?? 0,
          })),
        ),
    still: (mp4, second) =>
      Effect.tryPromise({
        try: async () => {
          const cut = cutter()
            .input(streamOf(mp4))
            .transform({ width: STILL_WIDTH })
            .output({ mode: "frame", time: `${second}s`, format: "jpg" })
          return new Uint8Array(await (await cut.response()).arrayBuffer())
        },
        catch: (cause) => new NoStill({ cause }),
      }),
  })
})
