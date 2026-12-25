import { type Decision, DecisionId, ReportId } from "@tact/api"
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
})
const answer = {
  id: ReportId.make("eu_report_00000000-0000-4000-8000-000000000009"),
  name: null,
  acted: true,
}
const kinds = (decisions: ReadonlyArray<Decision>, read: ReadonlyArray<string> = []) =>
  itemsOf({ decisions, answers: [answer] }, new Set(read)).map(({ kind }) => kind)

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
    ]),
    ["warningStays", "checkStays", "wrong", "answer"],
  )
})

it("leaves closed accounts and new face checks to their own screens", () => {
  const check = decision("1", "faceCheck")
  assert.deepStrictEqual(kinds([check, decision("2", "closed", "rejected")]), ["answer"])
  assert.strictEqual(newCheckIn({ decisions: [check], answers: [] }, new Set()), check)
  assert.isUndefined(newCheckIn({ decisions: [check], answers: [] }, new Set([check.id])))
})
