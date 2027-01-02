import { CLIP_SECONDS } from "@tact/api"

/** How far a finger goes from the button, in points. */
const CANCEL_AT = 90
const FREE_AT = 70
/** Before that, nobody knows yet which way it goes. */
const CHOOSES_AT = 8

export type Way = "left" | "up"

export interface Slide {
  readonly way: Way | null
  /** Where the button is then, seen from its place. */
  readonly x: number
  readonly y: number
  /** What sliding that far asks for. */
  readonly asks: "cancel" | "free" | null
}

/**
 * The button goes with the finger, but only straight to the left or straight up, where something
 * happens. It keeps to `before`, its way so far, until the finger has clearly gone the other way.
 */
export const slideOf = (dx: number, dy: number, before: Way | null): Slide => {
  const x = Math.min(0, dx)
  const y = Math.min(0, dy)
  if (Math.max(-x, -y) < CHOOSES_AT) return { way: null, x, y, asks: null }
  const goesUp = before === null ? -y > -x : before === "up" ? -x < 2 * -y : -y > 2 * -x
  return goesUp
    ? { way: "up", x: 0, y, asks: -y >= FREE_AT ? "free" : null }
    : { way: "left", x, y: 0, asks: -x >= CANCEL_AT ? "cancel" : null }
}

/** In decibels: what sounds like silence in a room, and like someone close to the phone. */
const QUIET = -50
const LOUD = -8

/** From 0 to 1. Microphones say how far below their loudest a sound is. */
export const loudnessOf = (decibels: number) =>
  Math.min(1, Math.max(0, (decibels - QUIET) / (LOUD - QUIET)))

/** How loud it is now. Two levels together, or it would flicker. */
export const loudNow = (levels: ReadonlyArray<number>) =>
  ((levels.at(-1) ?? 0) + (levels.at(-2) ?? 0)) / 2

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
