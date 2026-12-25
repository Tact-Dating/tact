import { NUDGE_FROM } from "../dates/wantsNudge.ts"
import { type Texts, textsOf } from "../texts/languages.ts"
import type { Thread } from "./thread.ts"

/** Before that they are still saying hello. */
const FROM = 3

const everyQuestion = new Set(Object.values(textsOf).flatMap(({ deeper }) => deeper.questions))

/**
 * A question that the app suggests once both have written something, until one of them has
 * asked it. After more messages comes the hint about a date, so there is never more than one.
 */
export const deeperQuestion = (
  { phase, me, peer, status, messages, pending, leaving }: Thread,
  { deeper }: Texts,
): string | null => {
  // A lost connection doesn't take it away, or the chat would jump.
  if (phase === "ended" || phase === "goodbye" || me === null) return null
  if (status === null || status.paused || leaving !== null) return null
  if (status.waitsFor !== null || status.date !== null) return null
  if (messages.length < FROM || messages.length >= NUDGE_FROM) return null
  const mine = messages.filter(({ from }) => from === me).length
  if (mine === 0 || mine === messages.length) return null
  if ([...messages, ...pending].some(({ text }) => everyQuestion.has(text))) return null
  // The same one each time they come back, and another one with somebody else.
  const sum = [...(peer?.id ?? "")].reduce((all, letter) => all + letter.charCodeAt(0), 0)
  return deeper.questions[sum % deeper.questions.length] ?? null
}
