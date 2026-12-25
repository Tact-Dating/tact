import type { FeedPerson, UserId } from "@tact/api"
import { assert, it } from "vitest"
import { mergeFeed, stillLiked } from "../src/feed/mergeFeed.ts"

const person = (id: string, age = 30) => ({ id, age }) as unknown as FeedPerson
const ids = (people: ReadonlyArray<FeedPerson>) => people.map(({ id }) => id).join(" ")

it("keeps everyone in their place when the feed is loaded again", () => {
  const shown = [person("a"), person("b"), person("c"), person("d")]
  const newest = [person("e"), person("d", 31), person("a")]
  // "b" was liked, so the server leaves them out. "c" is gone.
  const merged = mergeFeed(shown, newest, new Map([["b" as UserId, 0]]))
  assert.strictEqual(ids(merged), "a b d e")
  assert.strictEqual(merged[2]?.age, 31)
  assert.strictEqual(ids(mergeFeed([], newest, new Map())), "e d a")
})

it("forgets a like once the server shows that person again", () => {
  const [a, b, c, d] = ["a", "b", "c", "d"] as unknown as [UserId, UserId, UserId, UserId]
  const now = 100_000
  // "b" waits for the internet, and "c" was liked while the answer was on its way.
  const liked = new Map([
    [a, 0],
    [b, 0],
    [c, now - 1000],
    [d, 0],
  ])
  const newest = [person("a"), person("b"), person("c")]
  assert.deepStrictEqual([...stillLiked(liked, newest, new Set([b]), now).keys()], [b, c, d])
})
