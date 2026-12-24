import { Result, Schema } from "effect"
import { Base64 } from "effect/encoding"

/** How many numbers describe one of the layers of colors, from left to right and down. */
const numbersIn = (across: number, down: number) => {
  let count = 0
  for (let y = 0; y < down; y++) {
    for (let x = y === 0 ? 1 : 0; x * down < across * (down - y); x++) count++
  }
  return count
}

/** Whether every phone can draw it. One that is too short could crash those who see it. */
const isWhole = (hash: Uint8Array) => {
  const [, , third, fourth, fifth] = hash
  if (third === undefined || fourth === undefined || fifth === undefined) return false
  const seeThrough = third >= 0x80
  const longer = seeThrough ? 5 : 7
  const shorter = fourth & 7
  if (shorter === 0) return false
  const sides = [longer, Math.max(3, shorter)] as const
  const light = fifth >= 0x80 ? numbersIn(...sides) : numbersIn(sides[1], sides[0])
  const all = light + 2 * numbersIn(3, 3) + (seeThrough ? numbersIn(5, 5) : 0)
  return hash.length === (seeThrough ? 6 : 5) + Math.ceil(all / 2)
}

/**
 * The colors of a picture, very blurred, in about 25 bytes. The app shows them until
 * the picture itself is there. The phone that adds a picture makes them, as a
 * ThumbHash (https://evanw.github.io/thumbhash/) in base64.
 */
export const Blur = Schema.String.check(
  Schema.isMaxLength(64),
  Schema.makeFilter((text: string) => {
    const hash = Base64.decode(text)
    return (Result.isSuccess(hash) && isWhole(hash.success)) || "No ThumbHash"
  }),
)

/** Goes with an upload. Without one, people see a plain color until the picture is there. */
export const blurQuery = (blur: string | null) =>
  blur === null ? [] : [`blur=${encodeURIComponent(blur)}`]
