import type { FeedPerson, UserId } from "@tact/api"
import { assert, it } from "vitest"
import { passed } from "../src/feed/passed.ts"

const id = (name: string) => name as UserId
const people = ["a", "b", "c"].map((name) => ({ id: name }) as unknown as FeedPerson)
const from = (start: string | null, to: string | null, liked: ReadonlyArray<string> = []) =>
  passed(
    people,
    start === null ? null : id(start),
    to === null ? null : id(to),
    new Set(liked.map(id)),
  ).join(" ")

it("counts only those someone went past without a like", () => {
  assert.strictEqual(from("a", "b"), "a")
  assert.strictEqual(from("c", null), "c")
  assert.strictEqual(from("a", null, ["b"]), "a c")
  assert.strictEqual(from("a", "b", ["a"]), "")
  // Back, the first one of all, and someone who was blocked and is gone.
  assert.strictEqual(from("c", "a"), "")
  assert.strictEqual(from(null, "a"), "")
  assert.strictEqual(from("gone", "b"), "")
})
