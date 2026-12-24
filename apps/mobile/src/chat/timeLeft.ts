const MINUTE = 60_000
const HOUR = 60 * MINUTE

/** Rounds up, so a chat never claims to be gone while it is still there. */
export const timeLeft = (endsAt: number | null, now: number): string => {
  if (endsAt === null) return "No time limit"
  const left = endsAt - now
  if (left <= 0) return "Disappearing now"
  const minutes = Math.ceil(left / MINUTE)
  return minutes >= 60
    ? `Disappears in ${Math.ceil(left / HOUR)} h`
    : `Disappears in ${minutes} min`
}
