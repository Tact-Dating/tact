import { ASK_AT, FEED_LOW, type UserId } from "@tact/api"
import { assert, it } from "vitest"
import { isNearEnd } from "../src/feed/isNearEnd.ts"

const id = (name: string) => name as UserId
const people = ["a", "b", "c", "d", "e", "f"].map((name) => ({ id: id(name) }))

it("asks for more people shortly before the end, and only on the way there", () => {
  assert.isFalse(isNearEnd(people, id("a"), id("b")))
  assert.isTrue(isNearEnd(people, id("b"), id("c")))
  assert.isTrue(isNearEnd(people, id("f"), null))
  // Back, the first one of all, and someone who was looked at when everyone else came.
  assert.isFalse(isNearEnd(people, id("f"), id("e")))
  assert.isFalse(isNearEnd(people, null, id("e")))
  // The server must agree that there are few left, also with the one in front.
  assert.isAtMost(ASK_AT + 1, FEED_LOW)
})
