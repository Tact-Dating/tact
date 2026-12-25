import { assert, it } from "@effect/vitest"
import { Taste } from "@tact/api"
import { tastesToShow } from "../src/profile/shared.ts"

const like = (...tastes: ReadonlyArray<Taste>) => ({ hereFor: null, tastes })

it("shows what both like first, and only as much as fits", () => {
  const all = like(...Taste.literals)
  assert.deepStrictEqual(tastesToShow(like("kisses", "humor"), like("music", "kisses")), [
    "kisses",
    "music",
  ])
  const shown = tastesToShow(like("following", "kisses"), all)
  assert.deepStrictEqual(shown.slice(0, 2), ["kisses", "following"])
  assert.strictEqual(shown.length, 6)
  assert.deepStrictEqual(tastesToShow(like(), like()), [])
})
