import * as Cloudflare from "@alchemy.run/cloudflare"
import type { ReadWriteBucketClient } from "@alchemy.run/cloudflare/R2"
import { Effect } from "effect"
import { REGION } from "./region.ts"

/**
 * Pictures, videos and voice messages, in Cloudflare's R2. Nobody can reach the bucket from
 * outside: phones get files only from our server. The region can't be changed later.
 */
export const Files = Cloudflare.R2.Bucket("files", {
  jurisdiction: REGION,
  // The test server starts anew with another bucket. This one then goes with what is in it.
  forceDestroy: true,
})

/** Part `at` of a file that is read in parts of `size` bytes. */
export interface Part {
  readonly at: number
  readonly size: number
}

/** The whole file or a part that it has. Null when there is no such file. */
export const readFile = Effect.fnUntraced(function* (
  bucket: ReadWriteBucketClient,
  key: string,
  part?: Part,
) {
  const range = part && { offset: part.at * part.size, length: part.size }
  const found = yield* bucket.get(key, range ? { range } : {})
  return found === null ? null : new Uint8Array(yield* found.arrayBuffer())
})
