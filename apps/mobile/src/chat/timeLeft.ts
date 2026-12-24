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

/** Rounds up, so a chat never claims to be gone while it is still there. */
export const timeLeft = (endsAt: number | null, now: number, texts: Texts): string => {
  if (endsAt === null) return texts.chat.noLimit
  const left = endsAt - now
  return left <= 0 ? texts.chat.endsNow : texts.chat.endsIn(hoursOrMinutes(left, texts))
}

export const limitNote = (limitedUntil: number, now: number, texts: Texts): string =>
  texts.chat.tooMany(hoursOrMinutes(Math.max(limitedUntil - now, 1), texts))

export const hoursOrMinutes = (left: number, { time }: Texts) => {
  const minutes = Math.ceil(left / MINUTE)
  return minutes >= 60 ? time.hours(Math.ceil(left / HOUR)) : time.minutes(minutes)
}
