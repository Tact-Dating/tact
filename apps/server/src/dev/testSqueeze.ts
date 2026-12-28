import { Effect } from "effect"
import { SQUARE } from "../profiles/fingerprint.ts"
import type { Squeeze } from "../profiles/TakenDown.ts"

/**
 * Stands in for the tool that opens photos. It makes a pattern out of the bytes of the file, so
 * only exactly the same file is recognized.
 */
export const testSqueeze: Squeeze = (jpeg) =>
  Effect.promise(async () => {
    const square = new Uint8Array(SQUARE * SQUARE * 3)
    let noise = new Uint8Array(jpeg)
    for (let at = 0; at < square.length; at += noise.length) {
      noise = new Uint8Array(await crypto.subtle.digest("SHA-256", noise))
      square.set(noise, at)
    }
    return square
  })
