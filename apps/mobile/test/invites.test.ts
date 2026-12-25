import { inviteCodeIn, Language, newInviteCode, spacedCode } from "@tact/api"
import { expect, it } from "vitest"
import { messageWith } from "../src/invites/linkOf.ts"
import { textsOf } from "../src/texts/languages.ts"

const SITE = "https://example.com/"

it("sends a message from which the app can read the code again", () => {
  for (const language of Language.literals) {
    const code = newInviteCode()
    const texts = textsOf[language]
    const withLink = messageWith(code, texts, language, SITE)
    const folder = language === "pl" ? "" : `${language}/`
    expect(withLink).toContain(`https://example.com/${folder}i/#${code}\n`)
    const without = messageWith(code, texts, language, "")
    expect(without).not.toContain("http")
    for (const message of [withLink, without]) {
      expect(message).toContain(spacedCode(code))
      expect(inviteCodeIn(message)).toBe(code)
    }
  }
})
