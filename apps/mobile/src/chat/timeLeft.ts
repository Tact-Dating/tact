import type { Texts } from "../texts/languages.ts"

const MINUTE = 60_000
const HOUR = 60 * MINUTE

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
