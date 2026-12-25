import { inviteCodeIn, Language, newInviteCode, SITE_ADDRESS, spacedCode } from "@tact/api"
import { expect, it } from "vitest"
import { messageWith } from "../src/invites/linkOf.ts"
import { textsOf } from "../src/texts/languages.ts"

it("sends a message from which the app can read the code again", () => {
  for (const language of Language.literals) {
    const code = newInviteCode()
    const texts = textsOf[language]
    const message = messageWith(code, texts, language)
    const folder = language === "pl" ? "" : `${language}/`
    expect(message).toContain(`${SITE_ADDRESS}/${folder}i/#${code}\n`)
    expect(message).toContain(spacedCode(code))
    expect(inviteCodeIn(message)).toBe(code)
  }
})
