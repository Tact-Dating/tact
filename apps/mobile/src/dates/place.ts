import type { ChatDate, Message } from "@tact/api"
import { firstSeq, type Thread } from "../chat/thread.ts"

/** Whether a date is worth showing. One that nobody answered in time is not. */
export const isShown = (date: ChatDate | null, now: number): date is ChatDate =>
  date !== null && (date.state !== "asked" || now < date.startsAt)

/**
 * After how many of the messages the date stands. One that waits for an answer
 * stays below everything that is written meanwhile.
 */
export const placeOf = (date: ChatDate, messages: ReadonlyArray<Pick<Message, "seq">>) =>
  date.state === "asked" ? messages.length : messages.filter(({ seq }) => seq <= date.after).length

/** Whether the messages reach back to where the date stands. */
export const isLoadedAt = (date: ChatDate, thread: Pick<Thread, "messages" | "older">) =>
  date.state === "asked" || thread.older === "none" || date.after >= firstSeq(thread)
