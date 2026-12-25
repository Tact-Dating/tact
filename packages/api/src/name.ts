import { isInsultingName } from "./insults.ts"

export const NAME_LENGTH = { min: 2, max: 20 } as const

export type NameProblem = "length" | "contact" | "staff" | "insult"

const CONTACT = [
  /@\w/,
  /\d[\d\s().-]{4,}\d/,
  /\b(www|https?)\b/i,
  /\w\.(app|com|eu|io|me|net|org|pl)\b/i,
  /\b(insta|instagram|ig|snap|snapchat|telegram|tg|whatsapp|wa|onlyfans|of|tiktok|discord)\b\s*[:._-]/i,
  /\b(instagram|snapchat|telegram|whatsapp|onlyfans|tiktok|discord)\b/i,
]

/** Whether a text leads people out of Tact: a number, a link or another app. */
export const hidesContact = (text: string) => CONTACT.some((pattern) => pattern.test(text))

const STAFF = /\btact\b|\b(admin|administrator|moderator|support)\b/i

/** Names are free text, so this catches the obvious. People can report the rest. */
export const nameProblem = (name: string): NameProblem | null => {
  const length = [...name].length
  if (name !== name.trim() || length < NAME_LENGTH.min || length > NAME_LENGTH.max) return "length"
  if (/[@/\\]/.test(name) || hidesContact(name)) return "contact"
  if (STAFF.test(name)) return "staff"
  if (isInsultingName(name)) return "insult"
  return null
}
