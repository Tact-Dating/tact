/** Points per second. A finger that leaves faster than this throws the sheet. */
const THROW = 500
/** Less than this is no swipe, however fast it was. */
const LEAST = 16
const MOST = 160

/** Whether a sheet that was pulled down goes away when the finger leaves it. */
export const closesAfter = ({
  pulled,
  height,
  speed,
}: {
  /** How far it is under its place. */
  readonly pulled: number
  readonly height: number
  /** Downwards. */
  readonly speed: number
}): boolean => {
  "worklet"
  if (pulled < LEAST) return false
  if (Math.abs(speed) >= THROW) return speed > 0
  return pulled > Math.min(MOST, height / 3)
}
