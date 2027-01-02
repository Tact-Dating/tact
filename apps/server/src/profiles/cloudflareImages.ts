import * as Cloudflare from "@alchemy.run/cloudflare"
import type { RuntimeContext } from "alchemy/RuntimeContext"
import { Effect, Stream } from "effect"
import { SQUARE } from "./fingerprint.ts"
import type { Squeeze } from "./TakenDown.ts"

/**
 * Cloudflare's own tool for pictures opens a photo, which would take our server too long. It is
 * free 5,000 times a month. After that it fails on the free plan.
 */
export const cloudflareImages = Effect.gen(function* () {
  const images = yield* Cloudflare.Images.Images()
  const squeeze: Squeeze<RuntimeContext> = (jpeg) =>
    Effect.gen(function* () {
      const photo = yield* images.input(Stream.succeed(jpeg))
      const small = yield* photo
        .transform({ width: SQUARE, height: SQUARE, fit: "squeeze" })
        .output({ format: "rgb" })
      const answer = yield* small.response
      return new Uint8Array(yield* Effect.promise(() => answer.arrayBuffer()))
    })
  return squeeze
})
