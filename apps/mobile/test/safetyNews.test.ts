import { DateId, type Decision, DecisionId, ReportId } from "@tact/api"
import { assert, it } from "vitest"
import { itemsOf, newCheckIn } from "../src/safety/news.ts"

const decision = (
  id: string,
  measure: Decision["measure"],
  appeal: Decision["appeal"] = "possible",
): Decision => ({
  id: DecisionId.make(`eu_decision_00000000-0000-4000-8000-00000000000${id}`),
  measure,
  appeal,
  rule: "threats",
  note: "",
  decidedAt: 0,
  automatic: false,
  cancelled: [],
  missedAt: null,
  pause: null,
})
const answer = {
  id: ReportId.make("eu_report_00000000-0000-4000-8000-000000000009"),
  name: null,
  acted: true,
}
const kinds = (decisions: ReadonlyArray<Decision>, read: ReadonlyArray<string> = []) =>
  itemsOf({ decisions, answers: [answer], missed: [] }, new Set(read)).map(({ kind }) => kind)

it("shows what a moderator decided, refused photos last", () => {
  const photo = decision("1", "photo")
  assert.deepStrictEqual(kinds([photo, decision("2", "warning")]), ["warning", "answer", "photo"])
  assert.deepStrictEqual(kinds([photo], [photo.id]), ["answer"])
})

it("says how an appeal ended", () => {
  assert.deepStrictEqual(
    kinds([
      decision("1", "warning", "rejected"),
      decision("2", "faceCheck", "rejected"),
      decision("3", "closed", "reversed"),
      decision("4", "noDates", "rejected"),
    ]),
    ["warningStays", "checkStays", "wrong", "noDates", "answer"],
  )
})

it("shows both answers about a photo, also when the first one was read a moment ago", () => {
  const first = decision("1", "photo")
  const read = [first.id]
  assert.deepStrictEqual(kinds([decision("1", "photo", "rejected")], read), [
    "photoStays",
    "answer",
  ])
  assert.deepStrictEqual(kinds([decision("1", "photo", "reversed")], read), ["wrong", "answer"])
})

it("leaves closed accounts and new face checks to their own screens", () => {
  const check = decision("1", "faceCheck")
  assert.deepStrictEqual(kinds([check, decision("2", "closed", "rejected")]), ["answer"])
  assert.strictEqual(newCheckIn({ decisions: [check], answers: [], missed: [] }, new Set()), check)
  assert.isUndefined(
    newCheckIn({ decisions: [check], answers: [], missed: [] }, new Set([check.id])),
  )
})

it("asks about a missed date first, and shows what follows from it", () => {
  const date = { id: DateId.make("00000000-0000-4000-8000-000000000001"), startsAt: 0, place: "" }
  const decisions = [
    decision("1", "missedDate"),
    decision("2", "missedDate", "rejected"),
    decision("3", "noMessages"),
    decision("4", "noMessages", "reversed"),
  ]
  const kindsOf = (read: ReadonlyArray<string>) =>
    itemsOf({ decisions, answers: [], missed: [date] }, new Set(read)).map(({ kind }) => kind)
  assert.deepStrictEqual(kindsOf([]), [
    "missed",
    "missedWarning",
    "warningStays",
    "missedPause",
    "wrong",
  ])
  assert.notInclude(kindsOf([date.id]), "missed")
})
