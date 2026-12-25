import { type InviteCode, type Language, SITE_ADDRESS, spacedCode } from "@tact/api"
import type { Texts } from "../texts/en.ts"

/** The language of the landing page that has no folder of its own. */
const FIRST: Language = "pl"

/** What goes to other apps. The code comes after a "#", so no server on the way learns it. */
export const messageWith = (code: InviteCode, texts: Texts, language: Language) => {
  const folder = language === FIRST ? "" : `${language}/`
  const link = `${SITE_ADDRESS}/${folder}i/#${code}`
  return `${texts.invite.message}\n${link}\n${texts.invite.yourCode}: ${spacedCode(code)}`
}
