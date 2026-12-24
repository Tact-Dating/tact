import { assert, it } from "vitest"
import { roomAbove } from "../src/ui/roomAbove.ts"

it("makes room above a tight title without moving what is around it", () => {
  const { padding, top, bottom } = roomAbove(37, 41)
  assert.closeTo(padding + top + bottom, 0, 0.001)
  // From the baseline to the top edge there has to be room for an "Й", 0.862 of the size.
  const baseline = padding + 41 - 37 * 0.463
  assert.isAbove(baseline, 37 * 0.862)
})

it("leaves lines alone that are high enough", () => {
  assert.deepStrictEqual(roomAbove(20, 40), { padding: 0, top: 0, bottom: 0 })
})
