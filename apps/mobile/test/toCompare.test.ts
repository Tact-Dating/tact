import { type MyProfile, type Photo, PhotoId } from "@tact/api"
import { assert, it } from "vitest"
import { toCompare } from "../src/compare/toCompare.ts"
import { profileChange } from "../src/offline/actions.ts"

const id = (at: number) => PhotoId.make(`a0000000-0000-4000-8000-00000000000${at}`)
const photo = (at: number, state: Photo["state"] = "shown") =>
  ({ id: id(at), state, path: "" }) as Photo
const profile = (photos: ReadonlyArray<Photo>, matching: ReadonlyArray<number> | null) =>
  ({
    photos,
    video: null,
    matches: matching && { agreed: true, photos: matching.map(id), at: null },
  }) as unknown as MyProfile
const ids = (photos: ReadonlyArray<Photo>) => photos.map((one) => one.id)

it("compares only photos that others see and that don't match yet", () => {
  const photos = [photo(1), photo(2), photo(3, "refused"), photo(4, "asked"), photo(5)]
  assert.deepStrictEqual(ids(toCompare(profile(photos, []))), [id(1), id(2), id(5)])
  assert.deepStrictEqual(ids(toCompare(profile(photos, [1, 5]))), [id(2)])
})

it("forgets the match of a photo that was removed", () => {
  const remove = profileChange({ _tag: "RemovePhoto", id: id(1) })
  const after = remove?.(profile([photo(1), photo(2)], [1, 2]))
  assert.deepStrictEqual(after?.matches?.photos, [id(2)])
  // Where the server doesn't offer it, there is nothing to forget.
  assert.isNull(remove?.(profile([photo(1)], null)).matches)
})
