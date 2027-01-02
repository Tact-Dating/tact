import { Duration, Schema } from "effect"
import { DateId } from "./dates.ts"

/** The day after, when nobody is angry any more and nobody is still on the way. */
export const MISSED_ASKED_AFTER = Duration.hours(24)

/** A missed date counts for so long. The texts of the app say it too. */
export const MISSED_COUNTS_FOR = Duration.days(14)

/** The first missed date is a warning. After the next ones, they can't write for this long. */
export const PAUSES = { second: Duration.hours(24), later: Duration.days(7) } as const

/** In the order the app shows them. Only the first one says that it was their fault. */
export const MissedAnswer = Schema.Literals(["missed", "wasThere", "calledOff", "notSafe"])
export type MissedAnswer = typeof MissedAnswer.Type

/** Somebody waited for this person, who is asked what happened. It never says who waited. */
export const MissedDate = Schema.Struct({
  id: DateId,
  startsAt: Schema.Int,
  place: Schema.String,
})
export type MissedDate = typeof MissedDate.Type
