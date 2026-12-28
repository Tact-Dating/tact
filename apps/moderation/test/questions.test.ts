import { DecisionId, PhotoId, UserId } from "@tact/api"
import type { Queue } from "@tact/api/moderation"
import { assert, describe, it } from "vitest"
import { added } from "../src/photoTally.ts"
import { questionsOf, summaryOf } from "../src/questions.ts"
import { afterAppeal, afterCase, afterMissed, languageFor, textsIn } from "../src/reads.ts"
import { sentenceFor } from "../src/sentences.ts"

const HOUR = 3_600_000
const DAY = 24 * HOUR
const NOW = new Date(2026, 11, 28, 14, 0).getTime()

const idOf = (number: number) => `00000000-0000-4000-8000-00000000000${number}`
const personOf = (number: number) => UserId.make(`eu_user_${idOf(number)}`)
const [lena, kuba, ola, tomek] = [personOf(1), personOf(2), personOf(3), personOf(4)]
const people = [
  { id: lena, name: "Lena", photo: null },
  { id: kuba, name: "Kuba", photo: null },
  { id: ola, name: "Ola", photo: null },
  { id: tomek, name: "Tomek", photo: null },
]
const photoOf = (number: number, endsAt: number | null) => ({
  id: PhotoId.make(idOf(number)),
  isVideo: false,
  state: "checking" as const,
  since: NOW - number * HOUR,
  refusedBy: null,
  chat: endsAt === null ? null : { endsAt },
})
const nothing: Queue = { locked: [], missed: [], cases: [], appeals: [], photos: [] }
const ask = (queue: Partial<Queue>) =>
  questionsOf({ queue: { ...nothing, ...queue }, held: { chats: [], profiles: [] }, people }, NOW)

describe("the list of questions", () => {
  it("asks what a moderator can answer, and begins with what can't wait", () => {
    const all = ask({
      cases: [
        { about: kuba, reports: 3, reasons: ["other", "threats"], since: NOW - 3 * DAY },
        { about: lena, reports: 1, reasons: ["under18", "sexual"], since: NOW - HOUR },
      ],
      photos: [photoOf(1, null), photoOf(2, NOW + 3 * HOUR)],
      missed: [{ about: ola, dates: 1, since: NOW - HOUR }],
      appeals: [
        {
          decision: DecisionId.make(`eu_decision_${idOf(9)}`),
          about: tomek,
          measure: "closed",
          since: NOW - 2 * DAY,
          decidedBy: "ola@example.com",
        },
      ],
    })
    assert.deepStrictEqual(
      all.map(({ title, urgent }) => [title, urgent]),
      [
        ["Is Lena under 18?", true],
        ["2 photos to look at", true],
        ["Did Kuba threaten or insult someone?", false],
        ["Did Ola miss a date?", false],
        ["Should Tomek come back?", false],
      ],
    )
    assert.strictEqual(all[1]?.sub, "One is gone at 17:00, with its chat")
    // The one that is gone first is also the first to be shown.
    assert.deepStrictEqual(all[1]?.to, { at: "photo", id: PhotoId.make(idOf(2)) })
    assert.strictEqual(summaryOf(all), "Two can’t wait")
  })

  it("keeps reminding of what the police should know, on top of everything", () => {
    const [first] = ask({
      locked: [{ about: kuba, since: NOW - 2 * HOUR, canUnlockUntil: null }],
      cases: [{ about: lena, reports: 1, reasons: ["under18"], since: NOW }],
    })
    assert.strictEqual(first?.title, "Do the police know about Kuba?")
  })

  it("makes an appeal urgent before its two weeks are over", () => {
    const appealSince = (since: number) =>
      ask({
        appeals: [
          {
            decision: DecisionId.make(`eu_decision_${idOf(9)}`),
            about: tomek,
            measure: "warning",
            since,
            decidedBy: "ola@example.com",
          },
        ],
      })[0]
    assert.isFalse(appealSince(NOW - 11 * DAY)?.urgent)
    assert.isTrue(appealSince(NOW - 13 * DAY)?.urgent)
  })

  it("says when there is nothing to do", () => {
    assert.strictEqual(summaryOf(ask({})), "Nothing to do")
  })
})

describe("what the person reads", () => {
  it("is in a language they speak, if we have it", () => {
    assert.strictEqual(languageFor(["uk", "pl"]), "pl")
    assert.strictEqual(languageFor(["cs", "uk", "en"]), "en")
    assert.strictEqual(languageFor(["cs", "uk"]), "uk")
    assert.strictEqual(languageFor(["cs"]), "en")
    assert.strictEqual(languageFor([]), "en")
  })

  it("comes from the app's own texts", () => {
    const pl = textsIn("pl")
    assert.strictEqual(afterCase("closed", "threats", pl).title, pl.closed.title)
    assert.strictEqual(afterCase("warning", "threats", pl).title, pl.safetyNews.warning.title)
    assert.isFalse(afterAppeal("closed", "threats", pl).canAsk)
    assert.strictEqual(
      afterMissed("day", NOW - DAY, NOW, textsIn("en")).title,
      "You can't write until tomorrow, 14:00",
    )
  })

  it("has a ready sentence for each rule but the one that only a moderator can explain", () => {
    for (const language of ["pl", "en", "uk", "ru", "de", "es"] as const) {
      assert.isNotEmpty(sentenceFor(language, "money"))
      assert.isEmpty(sentenceFor(language, "other"))
    }
  })
})

it("counts how often the AI said the same", () => {
  const none = { up: 0, down: 0, compared: 0, agreed: 0 }
  const one = added(none, "shown", { said: "ADULT FINE", verdict: "shown" })
  const two = added(one, "refused", { said: "ADULT FINE", verdict: "shown" })
  assert.deepStrictEqual(added(two, "blurred", null), { up: 2, down: 1, compared: 2, agreed: 1 })
})
