import type { UserId } from "@tact/api"
import { assert, it } from "vitest"
import { firstSlot } from "../src/feed/firstSlot.ts"
import { stepAfter } from "../src/feed/stepAfter.ts"

const row = { before: 400, after: 400, speed: 0 }

it("goes on after a throw or after more than half of the way", () => {
  assert.strictEqual(stepAfter({ ...row, moved: 40, traveled: 40, speed: 900 }), 1)
  assert.strictEqual(stepAfter({ ...row, moved: -40, traveled: -40, speed: -900 }), -1)
  assert.strictEqual(stepAfter({ ...row, moved: 210, traveled: 210 }), 1)
  assert.strictEqual(stepAfter({ ...row, moved: 190, traveled: 190 }), 0)
  assert.strictEqual(stepAfter({ ...row, moved: -210, traveled: -210 }), -1)
  // The end of the feed is closer than a person is high.
  assert.strictEqual(stepAfter({ ...row, after: 220, moved: 120, traveled: 120 }), 1)
})

it("stays when the finger goes back before it leaves", () => {
  assert.strictEqual(stepAfter({ ...row, moved: 120, traveled: 120, speed: -900 }), 0)
})

it("takes the next swipe while the row still glides to its place", () => {
  // 300 are left to go, and the finger already throws it on.
  assert.strictEqual(stepAfter({ ...row, moved: -250, traveled: 50, speed: 900 }), 1)
  assert.strictEqual(stepAfter({ ...row, moved: -350, traveled: -50, speed: -900 }), -1)
})

const people = (ids: string) => [...ids].map((id) => ({ id: id as UserId }))

it("keeps whoever is in front where they are when others come and go", () => {
  // "c" is in front, in slot 2.
  assert.strictEqual(firstSlot(people("abcd"), people("bcde"), 0, 2), 1)
  assert.strictEqual(firstSlot(people("bcde"), people("abcde"), 1, 2), 0)
  // They are gone, so "d" comes into their slot.
  assert.strictEqual(firstSlot(people("abcd"), people("abd"), 0, 2), 0)
  // They were the last one: the end comes next, or someone new.
  assert.strictEqual(firstSlot(people("abc"), people("ab"), 0, 2), 0)
  assert.strictEqual(firstSlot(people("abc"), people("abx"), 0, 2), 0)
  // At the end, in slot 3, someone new comes in its place.
  assert.strictEqual(firstSlot(people("abc"), people("abcx"), 0, 3), 0)
  assert.strictEqual(firstSlot(people("abc"), [], 0, 3), 3)
})
