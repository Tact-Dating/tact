import { DecisionId, PhotoId, UserId } from "@tact/api"
import { assert, it } from "vitest"
import type { Place } from "../src/address.ts"
import { wayBetween } from "../src/moving.ts"

const uuid = "00000000-0000-4000-8000-000000000001"
const id = UserId.make(`eu_user_${uuid}`)
const photo = PhotoId.make(uuid)
const another = PhotoId.make(uuid.replace("1", "2"))
const decided: Place = { at: "decided", id: DecisionId.make(`eu_decision_${uuid}`) }

const goes = (way: string, from: Place, to: Place) =>
  assert.strictEqual(wayBetween(from, to), way, `${JSON.stringify(from)} to ${JSON.stringify(to)}`)

it("shifts between tabs in the order they stand in", () => {
  goes("right", { at: "todo" }, { at: "find" })
  goes("left", { at: "done" }, { at: "find" })
})

it("goes in to answer, and out again with Back", () => {
  const path: ReadonlyArray<Place> = [
    { at: "todo" },
    { at: "case", id },
    { at: "case", id, step: "choose" },
    { at: "case", id, step: "warning" },
  ]
  path.slice(1).forEach((to, index) => {
    const from = path[index]
    if (from === undefined) return
    goes("in", from, to)
    goes("out", to, from)
  })
  goes("in", { at: "case", id, step: "all" }, { at: "kept", id })
  goes("out", { at: "kept", id }, { at: "case", id, step: "all" })
})

it("goes on from a decision to the next question, and out to the list", () => {
  goes("in", { at: "case", id }, decided)
  goes("in", decided, { at: "photo", id: photo })
  goes("in", { at: "photo", id: photo, step: "why" }, { at: "photo", id: another })
  goes("out", { at: "photo", id: photo, step: "why" }, { at: "photo", id: photo })
  goes("in", { at: "photo", id: photo, step: "why" }, { at: "photos" })
  goes("in", { at: "ai" }, { at: "compare", id: photo })
  goes("in", { at: "compare", id: photo, step: "why" }, { at: "compare", id: another })
  goes("out", { at: "compare", id: photo }, { at: "ai" })
  goes("out", decided, { at: "todo" })
})
