import { Duration } from "effect"
import { type ChatDate, isAhead } from "./dates.ts"

/** Cancelling an agreed date counts only when it begins in less than this. */
export const LATE_CANCEL = Duration.hours(24)

/** So long it counts. The texts of the app say it too. */
export const LATE_CANCELS_COUNT_FOR = Duration.days(14)

/** With this many of them, they can't plan new dates for a while. */
export const TOO_MANY_LATE_CANCELS = 3

export const NO_DATES_FOR = Duration.days(7)

/** Cancelling this date now would count, unless they don't feel safe. */
export const isLateToCancel = (date: ChatDate | null, now: number): date is ChatDate =>
  isAhead(date, now) && date.startsAt - now < Duration.toMillis(LATE_CANCEL)
