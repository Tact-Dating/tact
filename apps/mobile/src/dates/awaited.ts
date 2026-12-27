import { type ChatDate, canSayHere } from "@tact/api"
import { withSaid } from "../chat/said.ts"
import type { Thread } from "../chat/thread.ts"

/** The date of this chat, if this person can arrive at it now and hasn't yet. */
export const awaited = (thread: Thread, now: number): ChatDate | null => {
  const { me, status } = withSaid(thread)
  const date = status?.date ?? null
  if (me === null || date === null || date.hereBy.includes(me)) return null
  return canSayHere(date, now) ? date : null
}
