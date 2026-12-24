import type { Thread } from "../chat/thread.ts"

/** The app suggests a date after so many messages, once both have really written. */
export const NUDGE_FROM = 10
const FROM_EACH = 3

/** Only the phone counts, and only while nobody has asked for a date in this chat. */
export const wantsNudge = ({ phase, me, status, messages, leaving }: Thread) => {
  if (phase !== "open" || status === null || status.paused || leaving !== null) return false
  if (status.date !== null || messages.length < NUDGE_FROM) return false
  const mine = messages.filter(({ from }) => from === me).length
  return mine >= FROM_EACH && messages.length - mine >= FROM_EACH
}
