import type { Message } from "@tact/api"
import { weekdayOf } from "../dates/days.ts"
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

/**
 * The messages that stand under the name of their day, with a time on it. Most chats are over
 * within a day, so nothing says that all of it is from today.
 */
export const newDays = (
  { messages, pending, older }: Pick<Thread, "messages" | "pending" | "older">,
  now: number,
): ReadonlyMap<string, number> => {
  const days = new Map<string, number>()
  let before: number | null = null
  const all: ReadonlyArray<Pick<Message, "id" | "sentAt">> = [
    ...messages,
    // The server will say when, but it won't be another day.
    ...pending.map(({ id }) => ({ id, sentAt: now })),
  ]
  for (const { id, sentAt } of all) {
    const day = midnight(sentAt)
    const isNew: boolean = before === null ? older === "none" && day < midnight(now) : day > before
    if (isNew) days.set(id, sentAt)
    before = Math.max(day, before ?? day)
  }
  return days
}
