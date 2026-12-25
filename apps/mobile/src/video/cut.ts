import { VIDEO_SECONDS } from "@tact/api"

/** The part of a film that stays, in seconds. */
export type Cut = readonly [from: number, to: number]

/** What is kept when nobody has moved anything. */
export const firstCut = (length: number): Cut => [0, Math.min(length, VIDEO_SECONDS.max)]

const between = (low: number, value: number, high: number) => Math.min(high, Math.max(low, value))

/**
 * Moves one end. The other one stays, unless the part would become too short or
 * too long. Then it is pushed or pulled along.
 */
export const moveCut = ([from, to]: Cut, end: 0 | 1, at: number, length: number): Cut => {
  const { max } = VIDEO_SECONDS
  const min = Math.min(VIDEO_SECONDS.min, length)
  if (end === 0) {
    const start = between(0, at, length - min)
    return [start, between(start + min, to, Math.min(length, start + max))]
  }
  const stop = between(min, at, length)
  return [between(Math.max(0, stop - max), from, stop - min), stop]
}

/** Like 0:07. */
export const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`
