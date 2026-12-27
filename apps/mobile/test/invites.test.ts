import { createRequire } from "node:module"
import {
  APP_INVITATION,
  inviteCodeIn,
  Language,
  newInviteCode,
  SITE_ADDRESS,
  spacedCode,
} from "@tact/api"
import { expect, it } from "vitest"
import { redirectSystemPath } from "../src/app/+native-intent.ts"
import { invitationIn } from "../src/invites/linkedCode.ts"
import { messageWith } from "../src/invites/linkOf.ts"
import { textsOf } from "../src/texts/languages.ts"

interface Links {
  readonly android: {
    readonly intentFilters: ReadonlyArray<{
      readonly data: ReadonlyArray<{ scheme: string; host: string; path: string }>
    }>
  }
}
const invitationLinks: (config: object) => Links = createRequire(import.meta.url)(
  "../plugins/invitationLinks.js",
)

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

it("finds the code in links that open the app, and leaves other links to the router", () => {
  const code = newInviteCode()
  for (const start of [APP_INVITATION, `${SITE_ADDRESS}/i/#`, `${SITE_ADDRESS}/de/i/#`]) {
    expect(invitationIn(start + code)).toEqual({ code })
    expect(redirectSystemPath({ path: start + code })).toBeNull()
  }
  expect(invitationIn(`${APP_INVITATION}AAAAAB`)).toEqual({ code: null })
  expect(invitationIn(`${SITE_ADDRESS}/en/i/`)).toEqual({ code: null })
  for (const path of ["/chats", "tact://person/1", "/"]) {
    expect(redirectSystemPath({ path })).toBe(path)
  }
  expect(redirectSystemPath({ path: "tact://signin?token=1" })).toBeNull()
})

it("tells Android about the links in every language", () => {
  const { android } = invitationLinks({ name: "Tact", slug: "tact" })
  const known = android.intentFilters.flatMap(({ data }) =>
    data.map(({ scheme, host, path }) => `${scheme}://${host}${path}`),
  )
  const code = newInviteCode()
  for (const language of Language.literals) {
    const link = messageWith(code, textsOf[language], language).split("\n")[1]
    expect(known).toContain(link?.split("#")[0])
  }
})
