import type { FeedPerson, UserId } from "@tact/api"
import { assert, it } from "vitest"
import { mergeFeed } from "../src/feed/mergeFeed.ts"

const person = (id: string, age = 30) => ({ id, age }) as unknown as FeedPerson
const ids = (people: ReadonlyArray<FeedPerson>) => people.map(({ id }) => id).join(" ")

it("keeps everyone in their place when the feed is loaded again", () => {
  const shown = [person("a"), person("b"), person("c"), person("d")]
  const newest = [person("e"), person("d", 31), person("a")]
  // "b" was liked, so the server leaves them out. "c" is gone.
  const merged = mergeFeed(shown, newest, new Set(["b" as UserId]))
  assert.strictEqual(ids(merged), "a b d e")
  assert.strictEqual(merged[2]?.age, 31)
  assert.strictEqual(ids(mergeFeed([], newest, new Set())), "e d a")
})
