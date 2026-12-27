import { COMPARING_CONSENT, Language, MATCHING_CONSENT } from "@tact/api"
import { assert, describe, it } from "vitest"
import { accountProblem } from "../src/account/problems.ts"
import { limitNote, openUntil } from "../src/chat/timeLeft.ts"
import { dayText } from "../src/texts/dayText.ts"
import { pickLanguage, type Texts, textsOf } from "../src/texts/languages.ts"
import { oneOrMore, polishForm, slavicForm } from "../src/texts/plural.ts"

const HOUR = 3_600_000

/** Every text of a language. Those with a value get one that fits. */
const allTexts = (texts: Texts) => {
  const found: Array<readonly [string, string]> = []
  const visit = (value: unknown, path: string) => {
    if (typeof value === "string") found.push([path, value])
    else if (typeof value === "function") {
      if (path === "time.date") return found.push([path, value(24, "May", 2026)])
      if (path === "match.both") return found.push([path, value("One thing", "Another thing")])
      if (path === "dates.agreedOn") return found.push([path, value(texts.dates.onWeekdays[6])])
      const isWait = /tooManyCodes|tooMany/.test(path)
      if (isWait) {
        found.push([`${path} minutes`, value(texts.time.minutes(5))])
        found.push([`${path} hours`, value(texts.time.hours(5))])
      } else if (/^signIn|^logins|addsLogin/.test(path)) {
        const onlyProviders = /signIn|confirmFirst|confirmWith|nowTheNewOne|addsLogin/.test(path)
        for (const kind of onlyProviders ? ["google"] : ["google", "phone"]) {
          found.push([`${path} ${kind}`, String(value(kind))])
        }
      } else found.push([path, value(5, 20, "coffee")])
    } else
      for (const [key, each] of Object.entries(value as object))
        visit(each, path ? `${path}.${key}` : key)
  }
  visit(texts, "")
  return found
}

describe.each(Language.literals)("the texts in %s", (language) => {
  const texts = textsOf[language]

  it("are all there and end properly", () => {
    for (const [path, text] of allTexts(texts)) {
      assert.match(text, /\S/, path)
      assert.notInclude(text, "undefined", path)
      assert.notInclude(text, "..", path)
      assert.notMatch(text, /^\s|\s$| {2}/, path)
    }
    assert.strictEqual(texts.born.months.length, 12)
    assert.strictEqual(new Set(texts.born.months).size, 12)
  })

  it("are in the right alphabet", () => {
    const cyrillic = language === "uk" || language === "ru"
    // Letters that look the same in both alphabets are easy to mix up.
    const mixed = /[a-z][\u0400-\u04FF]|[\u0400-\u04FF][a-z]/i
    const consents = [MATCHING_CONSENT.text[language], ...COMPARING_CONSENT.text[language]]
    const all = [...allTexts(texts), ...consents.map((text) => ["consent", text] as const)]
    for (const [path, text] of all) {
      assert.notMatch(text ?? "", mixed, path)
      if (!cyrillic) assert.notMatch(text ?? "", /[\u0400-\u04FF]/, path)
    }
    // Letters that exist in only one of the two.
    const wrong = { uk: /[ыэёъ]/i, ru: /[іїєґ]/i }
    if (cyrillic) for (const [path, text] of all) assert.notMatch(text, wrong[language], path)
  })
})

it("picks the first language of the phone that we have", () => {
  assert.strictEqual(pickLanguage(["fr", "uk", "pl"]), "uk")
  assert.strictEqual(pickLanguage(["fr", null]), "en")
})

it("knows the plural forms", () => {
  const rules = { pl: polishForm, uk: slavicForm, ru: slavicForm }
  for (const [language, form] of Object.entries(rules)) {
    const real = new Intl.PluralRules(language)
    for (let n = 0; n <= 125; n++)
      assert.strictEqual(form(n, "one", "few", "many"), real.select(n), `${language} ${n}`)
  }
  assert.strictEqual(oneOrMore(1, "day", "days"), "day")
  assert.strictEqual(textsOf.pl.born.yourAge(34).split(".")[0], "Masz 34 lata")
  assert.strictEqual(textsOf.ru.born.yourAge(21).split(".")[0], "Тебе 21 год")
  assert.strictEqual(textsOf.uk.born.yourAge(45).split(".")[0], "Тобі 45 років")
})

it("puts times into sentences", () => {
  const { pl, de } = textsOf
  assert.strictEqual(
    openUntil(new Date(2026, 11, 25, 9).getTime(), new Date(2026, 11, 24, 9).getTime(), pl),
    "Otwarty do jutra, 9:00",
  )
  assert.strictEqual(
    limitNote(5 * HOUR, 0, de),
    "Zu viele Nachrichten. In 5 Std. kannst du wieder schreiben.",
  )
  const resting = { reason: "resting", retryAfter: 22 * 24 * HOUR } as Parameters<
    typeof accountProblem
  >[0]
  assert.include(accountProblem(resting, textsOf.uk), "через 22 дні.")
})

it("writes dates in words", () => {
  const day = new Date(2027, 0, 23).getTime()
  assert.strictEqual(dayText(day, textsOf.en), "23 January 2027")
  assert.strictEqual(dayText(day, textsOf.uk), "23 січня 2027")
  assert.strictEqual(dayText(day, textsOf.de), "23. Januar 2027")
  assert.strictEqual(dayText(day, textsOf.es), "23 de enero de 2027")
})
