import { assert, it } from "vitest"
import { nextLook } from "../src/profile/nextLook.ts"

it("asks often at first, and less often once a person has to look", () => {
  assert.deepStrictEqual([0, 59_000, 60_000, 3_600_000].map(nextLook), [3000, 3000, 15_000, 15_000])
})
