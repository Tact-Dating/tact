import { type Handle, handleIn, handleToAskAbout } from "./handle.ts"
import { numberToAskAbout, phoneNumbersIn } from "./phoneNumber.ts"
import type { Thread } from "./thread.ts"

/** Something that lets people reach someone outside of Tact. */
export type Contact =
  { readonly kind: "number"; readonly shown: string } | ({ readonly kind: "handle" } & Handle)

const contactOf = (number: string | null, handle: () => Handle | null): Contact | null => {
  if (number !== null) return { kind: "number", shown: number }
  const found = handle()
  return found === null ? null : { kind: "handle", ...found }
}

/** For a text that begins a chat. */
export const contactIn = (text: string) =>
  contactOf(phoneNumbersIn(text)[0]?.shown ?? null, () => handleIn(text))

/** What this draft would share for the first time in this chat. */
export const contactToAskAbout = (
  draft: string,
  thread: Pick<Thread, "me" | "messages" | "pending">,
) => contactOf(numberToAskAbout(draft, thread), () => handleToAskAbout(draft, thread))
