import { assert, it } from "@effect/vitest"
import { type Photo, PhotoId, type PhotoState, type Video } from "@tact/api"
import { inCheck } from "../src/profile/inCheck.ts"

const idOf = (n: number) => PhotoId.make(`0b0e7a52-6c1b-4a53-9d5c-0d2f5f0d1a0${n}`)
const photo = (n: number, state: PhotoState): Photo => ({
  id: idOf(n),
  state,
  blur: null,
  path: "",
})
const video = (n: number, state: PhotoState): Video => ({
  ...photo(n, state),
  topic: "aboutMe",
  seconds: 5,
  captions: [],
})

it("finds the photos and the video that nobody has decided about", () => {
  const photos = [photo(1, "shown"), photo(2, "checking"), photo(3, "refused"), photo(4, "asked")]
  assert.deepStrictEqual(inCheck({ photos, video: video(5, "checking") }), [2, 4, 5].map(idOf))
  assert.deepStrictEqual(inCheck({ photos: [photo(1, "blurred")], video: null }), [])
  assert.deepStrictEqual(inCheck(undefined), [])
})
