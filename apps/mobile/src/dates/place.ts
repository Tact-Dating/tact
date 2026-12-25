import { type ChatDate, canSayHere, type Message } from "@tact/api"
import { firstSeq, type Thread } from "../chat/thread.ts"

/** Whether a date is worth showing. One that nobody answered in time is not. */
export const isShown = (date: ChatDate | null, now: number): date is ChatDate =>
  date !== null && (date.state !== "asked" || now < date.startsAt)

/**
 * One that waits for an answer stays below everything that is written meanwhile. So does one
 * that is about to begin, or nobody would find "I'm here".
 */
export const isLast = (date: ChatDate, now: number) =>
  date.state === "asked" || canSayHere(date, now)

/** After how many of the messages the date stands. */
export const placeOf = (
  date: ChatDate,
  messages: ReadonlyArray<Pick<Message, "seq">>,
  now: number,
) => (isLast(date, now) ? messages.length : messages.filter(({ seq }) => seq <= date.after).length)

/** Whether the messages reach back to where the date stands. */
export const isLoadedAt = (
  date: ChatDate,
  thread: Pick<Thread, "messages" | "older">,
  now: number,
) => isLast(date, now) || thread.older === "none" || date.after >= firstSeq(thread)
