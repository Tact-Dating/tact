import type { Message } from "@tact/api"
import { timeText, weekdayOf } from "../dates/days.ts"
import { dayText } from "../texts/dayText.ts"
import type { Texts } from "../texts/languages.ts"
import type { Thread } from "./thread.ts"

const midnight = (at: number, daysBefore = 0) => {
  const day = new Date(at)
  return new Date(day.getFullYear(), day.getMonth(), day.getDate() - daysBefore).getTime()
}

/** Like "Today", "Saturday" within the last days, or a date before that. */
export const sentDay = (at: number, now: number, texts: Texts) => {
  if (at >= midnight(now)) return texts.sentDay.today
  if (at >= midnight(now, 1)) return texts.sentDay.yesterday
  return at >= midnight(now, 6) ? weekdayOf(at, texts) : dayText(at, texts)
}

/** After so long without a message, the time says that the chat went on later. In milliseconds. */
const PAUSE = 3 * 60 * 60 * 1000

/** Something new begins in a chat: a day, or just more messages after a pause. */
export interface Break {
  readonly at: number
  readonly isNewDay: boolean
}

/** Like "Yesterday, 19:43", or only "19:43" when the day is the same. */
export const breakText = ({ at, isNewDay }: Break, now: number, texts: Texts) =>
  isNewDay ? texts.dates.at(sentDay(at, now, texts), timeText(at)) : timeText(at)

/**
 * The messages that have a time above them. Most chats are over within a day, so nothing says
 * that a chat began today.
 */
export const breaksIn = (
  { messages, pending, older }: Pick<Thread, "messages" | "pending" | "older">,
  now: number,
): ReadonlyMap<string, Break> => {
  const breaks = new Map<string, Break>()
  let before: number | null = null
  const all: ReadonlyArray<Pick<Message, "id" | "sentAt">> = [
    ...messages,
    // The server will say when, but it won't be much later.
    ...pending.map(({ id }) => ({ id, sentAt: now })),
  ]
  for (const { id, sentAt: at } of all) {
    const isNewDay: boolean =
      before === null
        ? older === "none" && midnight(at) < midnight(now)
        : midnight(at) > midnight(before)
    if (isNewDay || (before !== null && at - before >= PAUSE)) breaks.set(id, { at, isNewDay })
    before = Math.max(at, before ?? at)
  }
  return breaks
}
