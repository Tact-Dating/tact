import { type Handle, handleIn, type WordLists } from "@tact/api"
import { numberToAskAbout, phoneNumbersIn } from "./phoneNumber.ts"
import type { Thread } from "./thread.ts"

/** Something that lets people reach someone outside of Tact. */
export type Contact =
  { readonly kind: "number"; readonly shown: string } | ({ readonly kind: "handle" } & Handle)

/** The name that someone is about to share, or null. Each is asked about once in a chat. */
export const handleToAskAbout = (
  draft: string,
  { me, messages, pending }: Pick<Thread, "me" | "messages" | "pending">,
  lists?: WordLists,
): Handle | null => {
  const all = [
    ...messages.map(({ text, from }) => ({ text, mine: from === me })),
    ...pending.map(({ text }) => ({ text, mine: true })),
  ]
  const found = handleIn(draft, all, lists)
  if (found === null) return null
  const name = found.shown.replace("@", "").toLowerCase()
  return all.some(({ text }) => text.toLowerCase().includes(name)) ? null : found
}

const contactOf = (number: string | null, handle: () => Handle | null): Contact | null => {
  if (number !== null) return { kind: "number", shown: number }
  const found = handle()
  return found === null ? null : { kind: "handle", ...found }
}

/** For a text that begins a chat. */
export const contactIn = (text: string, lists?: WordLists) =>
  contactOf(phoneNumbersIn(text)[0]?.shown ?? null, () => handleIn(text, [], lists))

/** What this draft would share for the first time in this chat. */
export const contactToAskAbout = (
  draft: string,
  thread: Pick<Thread, "me" | "messages" | "pending">,
  lists?: WordLists,
) => contactOf(numberToAskAbout(draft, thread), () => handleToAskAbout(draft, thread, lists))
