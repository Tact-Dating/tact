import { type ChatDate, canSayHere, type Message, type UserId } from "@tact/api"
import { firstSeq, type Thread } from "../chat/thread.ts"

/** Whether a date is worth showing. One that nobody answered in time is not. */
export const isShown = (date: ChatDate | null, now: number): date is ChatDate =>
  date !== null && (date.state !== "asked" || now < date.startsAt)

/** After how many of the messages the date stands: where it was asked, or answered later. */
export const placeOf = (date: ChatDate, messages: ReadonlyArray<Pick<Message, "seq">>) =>
  messages.filter(({ seq }) => seq <= date.after).length

/** Whether the messages reach back to where the date stands. */
export const isLoadedAt = (date: ChatDate, thread: Pick<Thread, "messages" | "older">) =>
  thread.older === "none" || date.after >= firstSeq(thread)

/** Whether it still matters so much that people have to find it without looking for it. */
export const isOpen = (date: ChatDate, now: number) =>
  now < date.startsAt ? date.state === "asked" || date.state === "agreed" : canSayHere(date, now)

/** What someone can do about it right now. */
export const waitsFor = (date: ChatDate, me: UserId | null, now: number) =>
  date.state === "asked"
    ? date.askedBy !== me && ("answer" as const)
    : canSayHere(date, now) && !date.hereBy.some((id) => id === me) && ("here" as const)
