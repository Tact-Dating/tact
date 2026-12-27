import type { UserId } from "@tact/api"
import { assert, it } from "vitest"
import { addSkips, noSkips } from "../src/feed/skipsInRow.ts"

const ids = (...names: ReadonlyArray<string>) => names as unknown as ReadonlyArray<UserId>
const MINUTE = 60_000

it("counts each person once, and starts again after a rest", () => {
  const start = 1_000 * MINUTE
  const two = addSkips(noSkips, ids("a", "b"), start)
  assert.strictEqual(two.ids.size, 2)
  const three = addSkips(two, ids("b", "c"), start + 29 * MINUTE)
  assert.strictEqual(three.ids.size, 3)
  // Standing still is no rest that ended, and nobody new.
  assert.deepStrictEqual(addSkips(three, [], start + 90 * MINUTE), three)
  assert.strictEqual(addSkips(three, ids("d"), start + 60 * MINUTE).ids.size, 1)
})
