import { assert, it } from "@effect/vitest"
import { Taste } from "@tact/api"
import { type InCommon, tastesToShow } from "../src/profile/shared.ts"

const like = (...tastes: ReadonlyArray<Taste>) => ({ hereFor: null, tastes })

const shown = (own: InCommon, theirs: InCommon) =>
  tastesToShow(own, theirs).map(({ taste, isShared }) => (isShared ? `both: ${taste}` : taste))

it("shows what both like first, and only as much as fits", () => {
  assert.deepStrictEqual(shown(like("kisses", "humor"), like("music", "kisses")), [
    "both: kisses",
    "music",
  ])
  const all = shown(like("following", "kisses"), like(...Taste.literals))
  assert.deepStrictEqual(all.slice(0, 2), ["both: kisses", "both: following"])
  assert.strictEqual(all.length, 6)
  assert.deepStrictEqual(shown(like(), like()), [])
})
