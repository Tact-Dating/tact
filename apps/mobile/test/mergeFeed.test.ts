import type { FeedPerson, UserId } from "@tact/api"
import { assert, it } from "vitest"
import { mergeFeed, opensWith, stillLiked } from "../src/feed/mergeFeed.ts"

const person = (id: string, age = 30) => ({ id, age }) as unknown as FeedPerson
const ids = (people: ReadonlyArray<FeedPerson>) => people.map(({ id }) => id).join(" ")

it("keeps everyone in their place when the feed is loaded again", () => {
  const shown = [person("a"), person("b"), person("c"), person("d")]
  const newest = { people: [person("e"), person("d", 31), person("a")], gonePast: [] }
  // "b" was liked, so the server leaves them out. "c" is gone.
  const merged = mergeFeed(shown, newest, new Map([["b" as UserId, 0]]))
  assert.strictEqual(ids(merged), "a b d e")
  assert.strictEqual(merged[2]?.age, 31)
  assert.strictEqual(ids(mergeFeed([], newest, new Map())), "e d a")
})

it("puts those from earlier in front when they come back", () => {
  const people = ["a", "b", "c", "d", "e"].map((id) => person(id))
  const gonePast = ["a", "b", "c"] as unknown as ReadonlyArray<UserId>
  const merged = mergeFeed([person("c"), person("d")], { people, gonePast }, new Map())
  assert.strictEqual(ids(merged), "a b c d e")
})

it("opens with someone, also when they went past everyone", () => {
  const people = ["a", "b", "c"].map((id) => person(id))
  const past = (ids: string) => [...ids] as unknown as ReadonlyArray<UserId>
  assert.strictEqual(opensWith({ people, gonePast: [] }), "a")
  assert.strictEqual(opensWith({ people, gonePast: past("ab") }), "c")
  assert.strictEqual(opensWith({ people, gonePast: past("abc") }), "a")
  assert.isNull(opensWith({ people: [], gonePast: [] }))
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
