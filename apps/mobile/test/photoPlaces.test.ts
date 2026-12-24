import { assert, it } from "vitest"
import { moveTo, photoPlaces, placeUnder } from "../src/profile/photoPlaces.ts"

it("puts a photo in another place, and the others make room", () => {
  assert.deepStrictEqual(moveTo(["a", "b", "c"], "c", 0), ["c", "a", "b"])
  assert.deepStrictEqual(moveTo(["a", "b", "c"], "a", 2), ["b", "c", "a"])
  assert.deepStrictEqual(moveTo(["a", "b"], "a", 1), ["b", "a"])
})

it("knows which photo is under a finger", () => {
  const places = photoPlaces(342)
  assert.strictEqual(placeUnder(places, 3, 100, 150), 0)
  assert.strictEqual(placeUnder(places, 3, 300, 40), 1)
  assert.strictEqual(placeUnder(places, 3, 300, 280), 2)
  // There is no photo in the third place yet, and nothing outside.
  assert.strictEqual(placeUnder(places, 2, 300, 280), -1)
  assert.strictEqual(placeUnder(places, 3, 100, 600), -1)
})
