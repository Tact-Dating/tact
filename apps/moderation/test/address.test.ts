import { PhotoId, UserId } from "@tact/api"
import { assert, it } from "vitest"
import { addressOf, placeOf } from "../src/address.ts"
import { waitingFor } from "../src/words.ts"

const id = "00000000-0000-4000-8000-000000000001"

it("finds the way back from its own addresses", () => {
  for (const place of [
    { at: "queue" },
    { at: "log" },
    { at: "case", id: UserId.make(`eu_user_${id}`) },
    { at: "photo", id: PhotoId.make(id) },
  ] as const)
    assert.deepStrictEqual(placeOf(addressOf(place)), place)
})

it("shows the queue for anything else", () => {
  for (const hash of ["", "#/case", "#/case/nobody", "#/photo/../log", "#/else"])
    assert.deepStrictEqual(placeOf(hash), { at: "queue" })
})

it("says how long something has waited", () => {
  const HOUR = 3_600_000
  assert.deepStrictEqual(
    [0.5, 1, 47, 49].map((hours) => waitingFor(0, hours * HOUR)),
    ["less than an hour", "1 hour", "47 hours", "2 days"],
  )
})
