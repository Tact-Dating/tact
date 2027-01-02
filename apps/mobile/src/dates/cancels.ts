import { type ChatDate, isLateToCancel, TOO_MANY_LATE_CANCELS } from "@tact/api"

/**
 * What it means to cancel now. "late" counts, unless they don't feel safe. After "oneTooMany"
 * they can't plan new dates for a while.
 */
export type Cancels = "fine" | "late" | "oneTooMany"

/** `lateCancels` is how many count already. */
export const cancelsNow = (date: ChatDate | null, lateCancels: number, now: number): Cancels => {
  if (!isLateToCancel(date, now)) return "fine"
  return lateCancels + 1 >= TOO_MANY_LATE_CANCELS ? "oneTooMany" : "late"
}
