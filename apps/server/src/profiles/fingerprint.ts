/** The photo is squeezed to a square of this many pixels first. */
export const SQUARE = 64

/** How many waves are looked at in each direction, from the widest on. */
const WAVES = 16

const BITS = WAVES * WAVES

/**
 * How many of the bits may differ in the same photo. Resizing, compressing or brightening one
 * changes a few. Two different photos differ in about half of them.
 */
const SAME_WITHIN = 31

/** Below this there is so little in a picture that others would look the same. */
const ENOUGH_DETAIL = 50

/** Row by wave, for a cosine transform. The first wave is the mean brightness, so it is left out. */
const COSINES = Array.from({ length: WAVES }, (_, wave) =>
  Array.from({ length: SQUARE }, (_, at) =>
    Math.cos((Math.PI / 2 / SQUARE) * (wave + 1) * (2 * at + 1)),
  ),
)

const brightness = (rgb: Uint8Array) =>
  Array.from(
    { length: SQUARE * SQUARE },
    (_, at) =>
      0.299 * (rgb[at * 3] ?? 0) + 0.587 * (rgb[at * 3 + 1] ?? 0) + 0.114 * (rgb[at * 3 + 2] ?? 0),
  )

/** How much changes from one pixel to the next. Small changes are only noise. */
const detailOf = (pixels: ReadonlyArray<number>) => {
  const change = (from: number, to: number) =>
    Math.trunc((Math.abs((pixels[from] ?? 0) - (pixels[to] ?? 0)) * 100) / 255)
  let sum = 0
  for (let y = 0; y < SQUARE; y++) {
    for (let x = 0; x < SQUARE; x++) {
      const at = y * SQUARE + x
      if (x + 1 < SQUARE) sum += change(at, at + 1)
      if (y + 1 < SQUARE) sum += change(at, at + SQUARE)
    }
  }
  return sum / 90
}

const sumOf = (length: number, each: (at: number) => number) => {
  let sum = 0
  for (let at = 0; at < length; at++) sum += each(at)
  return sum
}

/**
 * What a photo looks like in 256 bits, close to Facebook's PDQ: which of its widest waves of
 * light and dark are stronger than the others. Null when there is too little to see in it.
 */
export const fingerprintOf = (rgb: Uint8Array): string | null => {
  if (rgb.length !== SQUARE * SQUARE * 3) return null
  const pixels = brightness(rgb)
  if (detailOf(pixels) < ENOUGH_DETAIL) return null
  const rows = COSINES.map((wave) =>
    Array.from({ length: SQUARE }, (_, x) =>
      sumOf(SQUARE, (y) => (wave[y] ?? 0) * (pixels[y * SQUARE + x] ?? 0)),
    ),
  )
  const waves = rows.flatMap((row) =>
    COSINES.map((wave) => sumOf(SQUARE, (x) => (wave[x] ?? 0) * (row[x] ?? 0))),
  )
  const median = waves.toSorted((a, b) => a - b)[BITS / 2] ?? 0
  const bits = waves.map((wave) => (wave >= median ? "1" : "0")).join("")
  return Array.from({ length: BITS / 4 }, (_, at) =>
    Number.parseInt(bits.slice(at * 4, at * 4 + 4), 2).toString(16),
  ).join("")
}

const onesIn = (digit: number) =>
  (digit & 1) + ((digit >> 1) & 1) + ((digit >> 2) & 1) + (digit >> 3)

/** In how many bits two fingerprints differ. */
export const distance = (a: string, b: string) =>
  sumOf(BITS / 4, (at) =>
    onesIn(Number.parseInt(a.charAt(at), 16) ^ Number.parseInt(b.charAt(at), 16)),
  )

export const isSamePhoto = (a: string, b: string) => distance(a, b) <= SAME_WITHIN
