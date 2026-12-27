import { shortDay, timeText } from "../dates/days.ts"
import type { Texts } from "../texts/languages.ts"

const MINUTE = 60_000
const HOUR = 60 * MINUTE

/**
 * While a moderator waits for someone's new face check, the time of a chat stands still. The
 * server says that with an end that is weeks away. A date can do the same, so ask whether the
 * chat is paused first.
 */
export const isOnHold = (endsAt: number | null, now: number) =>
  endsAt !== null && endsAt - now > 7 * 24 * HOUR

const midnight = (at: number, more = 0) => {
  const day = new Date(at)
  return new Date(day.getFullYear(), day.getMonth(), day.getDate() + more).getTime()
}

/** Like "tomorrow, 19:40", as it stands after "until". */
export const untilText = (at: number, now: number, texts: Texts): string => {
  const day =
    at < midnight(now, 1)
      ? texts.chat.today
      : at < midnight(now, 2)
        ? texts.chat.tomorrow
        : shortDay(at, texts)
  return texts.dates.at(day, timeText(at))
}

/** Like "Open until tomorrow, 19:40". */
export const openUntil = (endsAt: number | null, now: number, texts: Texts): string => {
  if (endsAt === null) return texts.chat.noLimit
  return endsAt <= now ? texts.chat.endsNow : texts.chat.openUntil(untilText(endsAt, now, texts))
}

export const limitNote = (limitedUntil: number, now: number, texts: Texts): string =>
  texts.chat.tooMany(hoursOrMinutes(Math.max(limitedUntil - now, 1), texts))

/** Rounds up, so that nothing claims to be over while it is still there. */
const inWords = (
  left: number,
  words: { hours: (n: number) => string; minutes: (n: number) => string },
) => {
  const minutes = Math.max(Math.ceil(left / MINUTE), 1)
  return minutes >= 60 ? words.hours(Math.ceil(left / HOUR)) : words.minutes(minutes)
}

export const hoursOrMinutes = (left: number, { time }: Texts) => inWords(left, time)

/** Like "This chat is open for 3 more hours." */
export const lastCallText = (left: number, { lastCall }: Texts) => inWords(left, lastCall)
