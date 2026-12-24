import { CLIP_SECONDS } from "@tact/api"

/** How far a finger goes from the button, in points. */
const CANCEL_AT = 90
const FREE_AT = 70

/** What sliding the finger away from the button asks for. */
export const pullOf = (dx: number, dy: number): "cancel" | "free" | null => {
  if (-dy >= FREE_AT && -dy > -dx) return "free"
  return -dx >= CANCEL_AT ? "cancel" : null
}

/** In decibels: what sounds like silence in a room, and like someone close to the phone. */
const QUIET = -50
const LOUD = -8

/** From 0 to 1. Microphones say how far below their loudest a sound is. */
export const loudnessOf = (decibels: number) =>
  Math.min(1, Math.max(0, (decibels - QUIET) / (LOUD - QUIET)))

/** As many as fit next to the play button. */
export const BARS = 22

/** How a voice message looks: its loudest moments from start to end, each as one digit. */
export const barsOf = (levels: ReadonlyArray<number>) => {
  if (levels.length === 0) return ""
  const loudest = Math.max(...levels)
  return Array.from({ length: BARS }, (_, bar) => {
    const from = Math.floor((bar * levels.length) / BARS)
    const to = Math.max(from + 1, Math.floor(((bar + 1) * levels.length) / BARS))
    // People who talk quietly should see bars, too.
    const level = Math.max(...levels.slice(from, to)) / Math.max(0.3, loudest)
    return Math.round(level * 9)
  }).join("")
}

/** Files are a little longer than the clock says. */
export const longest = (kind: keyof typeof CLIP_SECONDS) => CLIP_SECONDS[kind].max - 0.5
