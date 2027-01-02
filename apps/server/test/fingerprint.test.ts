import { assert, describe, it } from "@effect/vitest"
import { distance, fingerprintOf, isSamePhoto, SQUARE } from "../src/profiles/fingerprint.ts"

/** A picture of a few soft spots, always the same for one number. */
const picture = (
  seed: number,
  change: (light: number, at: number) => number = (light) => light,
) => {
  const chance = (nth: number) => {
    const wild = Math.sin(seed * 127.1 + nth * 311.7) * 43758.5453
    return wild - Math.floor(wild)
  }
  const spots = Array.from({ length: 60 }, (_, nth) => ({
    x: chance(nth * 4) * SQUARE,
    y: chance(nth * 4 + 1) * SQUARE,
    wide: 1.5 + chance(nth * 4 + 2) * 5,
    light: chance(nth * 4 + 3) * 160 - 80,
  }))
  return Uint8Array.from({ length: SQUARE * SQUARE * 3 }, (_, byte) => {
    const at = Math.floor(byte / 3)
    const [x, y] = [at % SQUARE, Math.floor(at / SQUARE)]
    const light = spots.reduce(
      (sum, spot) =>
        sum + spot.light * Math.exp(-((x - spot.x) ** 2 + (y - spot.y) ** 2) / spot.wide ** 2),
      128,
    )
    return Math.max(0, Math.min(255, Math.round(change(light, at))))
  })
}

const printOf = (rgb: Uint8Array) => {
  const made = fingerprintOf(rgb)
  if (made === null) throw new Error("There is too little in it")
  return made
}

describe("a fingerprint", () => {
  it("stays nearly the same when a photo gets lighter or loses some quality", () => {
    for (const seed of [1, 2, 3, 4]) {
      const first = printOf(picture(seed))
      assert.match(first, /^[0-9a-f]{64}$/)
      assert.isTrue(isSamePhoto(first, printOf(picture(seed, (light) => light * 0.8 + 20))))
      const rough = picture(seed, (light, at) => light + ((at * 7919) % 9) - 4)
      assert.isTrue(isSamePhoto(first, printOf(rough)))
    }
  })

  it("is another one for another photo", () => {
    const prints = Array.from({ length: 30 }, (_, seed) => printOf(picture(seed)))
    const apart = prints.flatMap((a, at) => prints.slice(at + 1).map((b) => distance(a, b)))
    assert.isAbove(Math.min(...apart), 60)
  })

  it("is not made where there is nothing to tell apart", () => {
    assert.isNull(fingerprintOf(new Uint8Array(SQUARE * SQUARE * 3).fill(120)))
    assert.isNull(fingerprintOf(new Uint8Array(10)))
  })
})
