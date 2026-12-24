export const NAME_LENGTH = { min: 2, max: 20 } as const

export type NameProblem = "length" | "contact" | "staff"

const CONTACT = [
  /[@/\\]/,
  /\d[\d\s().-]{4,}\d/,
  /\b(www|https?)\b/i,
  /\w\.(app|com|eu|io|me|net|org|pl)\b/i,
  /\b(insta|instagram|ig|snap|snapchat|telegram|tg|whatsapp|wa|onlyfans|of|tiktok|discord)\b\s*[:._-]/i,
  /\b(instagram|snapchat|telegram|whatsapp|onlyfans|tiktok|discord)\b/i,
]

const STAFF = /\btact\b|\b(admin|administrator|moderator|support)\b/i

/** Names are free text, so this catches the obvious. People can report the rest. */
export const nameProblem = (name: string): NameProblem | null => {
  const length = [...name].length
  if (name !== name.trim() || length < NAME_LENGTH.min || length > NAME_LENGTH.max) return "length"
  if (CONTACT.some((pattern) => pattern.test(name))) return "contact"
  if (STAFF.test(name)) return "staff"
  return null
}
