import { hidesContact } from "./contact.ts"
import { isInsultingName } from "./insults.ts"
import type { WordLists } from "./wordLists.ts"

export const NAME_LENGTH = { min: 2, max: 20 } as const

export type NameProblem = "length" | "contact" | "staff" | "insult"

const STAFF = /\btact\b|\b(admin|administrator|moderator|support)\b/i

/** Names are free text, so this catches the obvious. People can report the rest. */
export const nameProblem = (name: string, lists?: WordLists): NameProblem | null => {
  const length = [...name].length
  if (name !== name.trim() || length < NAME_LENGTH.min || length > NAME_LENGTH.max) return "length"
  if (/[@/\\]/.test(name) || hidesContact(name, lists)) return "contact"
  if (STAFF.test(name)) return "staff"
  if (isInsultingName(name)) return "insult"
  return null
}
