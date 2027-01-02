import { DecisionId, PhotoId, UserId } from "@tact/api"
import { assert, it } from "vitest"
import { addressOf, placeOf } from "../src/address.ts"
import { reasonOf } from "../src/history.ts"
import { waitingFor } from "../src/words.ts"

const id = "00000000-0000-4000-8000-000000000001"

const person = UserId.make(`eu_user_${id}`)

it("finds the way back from its own addresses", () => {
  for (const place of [
    { at: "todo" },
    { at: "find" },
    { at: "errors" },
    { at: "delete" },
    { at: "delete", step: "code" },
    { at: "kept" },
    { at: "kept", id: person },
    { at: "scores", id: person },
    { at: "case", id: person },
    { at: "case", id: person, step: "faceCheck" },
    { at: "missed", id: person, step: "reads" },
    { at: "locked", id: person },
    { at: "photo", id: PhotoId.make(id) },
    { at: "photo", id: PhotoId.make(id), step: "why" },
    { at: "compare", id: PhotoId.make(id), step: "why" },
    { at: "decided", id: DecisionId.make(`eu_decision_${id}`) },
  ] as const)
    assert.deepStrictEqual(placeOf(addressOf(place)), place)
})

it("shows the list for anything else", () => {
  for (const hash of ["", "#/case", "#/case/nobody", "#/photo/../done", "#/else"])
    assert.deepStrictEqual(placeOf(hash), { at: "todo" })
  assert.deepStrictEqual(placeOf(`#/case/${person}/else`), { at: "case", id: person })
})

it("says how long something has waited", () => {
  const HOUR = 3_600_000
  assert.deepStrictEqual(
    [0.5, 1, 47, 49].map((hours) => waitingFor(0, hours * HOUR)),
    ["less than an hour", "1 hour", "47 hours", "2 days"],
  )
})

it("tells in the log why an ended chat was needed", () => {
  assert.strictEqual(
    reasonOf("report: He threatens her: twice"),
    "A report. He threatens her: twice",
  )
  assert.strictEqual(reasonOf("Letter 12"), "Letter 12")
})
