/** Points per second. A finger that leaves faster than this throws the row. */
const THROW = 250

/**
 * Where a row goes when the finger leaves it: one back, one on, or neither. All
 * numbers grow in the direction of "on".
 */
export const stepAfter = ({
  moved,
  before,
  after,
  traveled,
  speed,
}: {
  /** How far the row is from its place. It can still be on its way there. */
  readonly moved: number
  /** How far it is to the place before, and to the one after. */
  readonly before: number
  readonly after: number
  /** How far the finger went. */
  readonly traveled: number
  readonly speed: number
}): -1 | 0 | 1 => {
  "worklet"
  if (Math.abs(speed) >= THROW) {
    const ahead = speed > 0 ? 1 : -1
    // Someone who changed their mind moves back, and only undoes what they did.
    if (traveled * ahead > 0 || moved * ahead > 0) return ahead
    return 0
  }
  if (moved > after / 2) return 1
  if (moved < -before / 2) return -1
  return 0
}
