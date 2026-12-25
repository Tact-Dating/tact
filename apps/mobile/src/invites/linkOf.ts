import { type InviteCode, type Language, spacedCode } from "@tact/api"
import type { Texts } from "../texts/en.ts"

/** The language of the landing page that has no folder of its own. */
const FIRST: Language = "pl"

/** What goes to other apps. The code comes after a "#", so no server on the way learns it. */
export const messageWith = (
  code: InviteCode,
  texts: Texts,
  language: Language,
  site = process.env.EXPO_PUBLIC_SITE_ADDRESS,
) => {
  const last = `${texts.invite.yourCode}: ${spacedCode(code)}`
  if (!site) return `${texts.invite.messageWithCode}\n${last}`
  const folder = language === FIRST ? "" : `${language}/`
  return `${texts.invite.message}\n${site.replace(/\/+$/, "")}/${folder}i/#${code}\n${last}`
}
