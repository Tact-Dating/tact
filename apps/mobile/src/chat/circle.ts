/** Around the ring of a round video, from the top and with the clock. All of these are worklets. */

/** How wide the part of a round video is that a finger can slide along, in points. */
const BAND = 44

/** Whether a finger lands on the ring, and not on the middle, where a tap pauses. */
export const isOnRing = (x: number, y: number, size: number) => {
  "worklet"
  return Math.hypot(x - size / 2, y - size / 2) > size / 2 - BAND
}

/** Which part of the video lies there, from 0 to 1. */
export const partAt = (x: number, y: number, size: number) => {
  "worklet"
  const turn = Math.atan2(x - size / 2, size / 2 - y) / (2 * Math.PI)
  return turn < 0 ? turn + 1 : turn
}

/** Where a sliding finger takes it. The end and the start touch at the top, and it stops there. */
export const slideTo = (from: number, to: number) => {
  "worklet"
  const by = to - from - Math.round(to - from)
  return Math.min(1, Math.max(0, from + by))
}

/** Left free above and below a round video that got larger. */
const ROOM = 12

/** From the top of the phone, in points. */
interface Span {
  readonly top: number
  readonly bottom: number
}

/**
 * How far the messages have to come down, so that a round video fits on the screen once it
 * is `size` high. It grows upwards. Below zero they go up.
 */
export const makeRoom = (circle: Span, size: number, list: Span) => {
  const above = list.top + ROOM - (circle.bottom - size)
  if (above > 0) return above
  // One that is cut off at the bottom may only go up as far as there is room above it.
  return Math.min(0, Math.max(above, list.bottom - ROOM - circle.bottom))
}
