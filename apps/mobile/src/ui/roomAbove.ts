/** Ascent and descent of the fonts of our titles, as parts of its size. */
const NATURAL_LINE = 0.92 + 0.42

/** Enough for a letter with an accent, like "Й" at the start of a title. */
const ACCENT = 0.1

/**
 * iPhones put lines that are tighter than the font wants too high, and cut off what
 * is above the first one. This brings the words back to where Android and browsers
 * have them, with room above, and takes as much space as before.
 */
export const roomAbove = (fontSize: number, lineHeight: number) => {
  const tooHigh = Math.max(0, (fontSize * NATURAL_LINE - lineHeight) / 2)
  if (tooHigh === 0) return { padding: 0, top: 0, bottom: 0 }
  const accent = fontSize * ACCENT
  return { padding: tooHigh + accent, top: -accent, bottom: -tooHigh }
}
