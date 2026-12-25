import { Duration, Schema } from "effect"

/** A link stops connecting people after this, or after so many. The app then has a new one. */
export const INVITE_LASTS = Duration.days(30)
export const INVITE_FOR = 50

/** So many of those who joined with a link are shown at once. */
export const INVITED_SHOWN = 10

/** The page behind the links, like "https://example.com/i". Null as long as there is none. */
export const INVITE_PAGE: string | null = null

/** Without I, O, 0 and 1, which look alike. */
const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
const LENGTH = 6

/** The last letter follows from the others, so the phone notices a typo by itself. */
const lastFor = (start: string) =>
  LETTERS.charAt(
    // Odd factors, because with those every single wrong letter changes the sum.
    [...start].reduce((sum, letter, at) => sum + LETTERS.indexOf(letter) * (2 * at + 1), 0) %
      LETTERS.length,
  )

const isInviteCode = (code: string) =>
  code.length === LENGTH &&
  [...code].every((letter) => LETTERS.includes(letter)) &&
  lastFor(code.slice(0, -1)) === code.at(-1)

export const InviteCode = Schema.String.check(
  Schema.makeFilter((code: string) => isInviteCode(code) || "No such code"),
).pipe(Schema.brand("InviteCode"))
export type InviteCode = typeof InviteCode.Type

export const newInviteCode = (): InviteCode => {
  const start = [...crypto.getRandomValues(new Uint8Array(LENGTH - 1))]
    .map((byte) => LETTERS.charAt(byte % LETTERS.length))
    .join("")
  return InviteCode.make(start + lastFor(start))
}

/** Easier to read out and to type: "K7P 4M2". */
export const spacedCode = (code: InviteCode) => `${code.slice(0, 3)} ${code.slice(3)}`

/** The code in what someone typed or pasted, which can be the whole message or the link. */
export const inviteCodeIn = (text: string): InviteCode | null => {
  const whole = text.toUpperCase().replace(/[\s-]/g, "")
  if (isInviteCode(whole)) return InviteCode.make(whole)
  const found = text.match(/(?<![\p{L}\d])[A-Z\d]{3}[ -]?[A-Z\d]{3}(?![\p{L}\d])/gu) ?? []
  const code = found.map((each) => each.replace(/[ -]/, "")).find(isInviteCode)
  return code === undefined ? null : InviteCode.make(code)
}

/** The own link. The code is null while it is switched off. */
export const Invite = Schema.Struct({ code: Schema.NullOr(InviteCode) })
export type Invite = typeof Invite.Type
