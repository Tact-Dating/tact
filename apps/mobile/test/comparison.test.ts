import { PhotoId } from "@tact/api"
import { assert, it } from "vitest"
import {
  type Comparison,
  candidateOf,
  nextStep,
  unmatchedOf,
  withFace,
} from "../src/compare/comparison.ts"
import { isNew } from "../src/compare/toCompare.ts"

const face = { x: 0.3, y: 0.1, width: 0.4, height: 0.4 }
const id = (at: number) => PhotoId.make(`a0000000-0000-4000-8000-00000000000${at}`)
const candidate = (at: number, faces: number) =>
  candidateOf(id(at), at, "", {
    width: 800,
    height: 1000,
    faces: Array.from({ length: faces }, () => face),
  })
const comparison = (
  candidates: Comparison["candidates"],
  known: ReadonlyArray<string> = [],
): Comparison => ({ step: { at: "loading" }, candidates, known })

it("asks about each photo with several faces first", () => {
  const one = candidate(1, 1)
  const two = candidate(2, 2)
  const three = candidate(3, 3)
  assert.deepStrictEqual(nextStep(comparison([one, two, three])), { at: "which", asked: two })
  const answered = withFace([one, two, three], two, face)
  assert.deepStrictEqual(nextStep(comparison(answered)), { at: "which", asked: three })
  assert.deepStrictEqual(nextStep(comparison(withFace(answered, three, "skipped"))), {
    at: "scan",
  })
})

it("looks into the camera only while no photo matches yet", () => {
  assert.deepStrictEqual(nextStep(comparison([candidate(1, 1)])), { at: "scan" })
  assert.deepStrictEqual(nextStep(comparison([candidate(1, 1)], ["a.jpg"])), { at: "comparing" })
})

it("ends without the camera when there is no face to compare", () => {
  assert.deepStrictEqual(nextStep(comparison([candidate(1, 0)])), { at: "result" })
  const skipped = withFace([candidate(1, 2)], candidate(1, 2), "skipped")
  assert.deepStrictEqual(nextStep(comparison(skipped, ["a.jpg"])), { at: "result" })
})

const photo = (at: number) => ({ id: id(at), path: "", blur: null, state: "shown" }) as const
const profile = (photos: ReadonlyArray<number>, matching: ReadonlyArray<number>) => ({
  photos: photos.map(photo),
  matches: { agreed: true, photos: matching.map(id), at: null },
})

it("asks only about photos that were compared and don't match", () => {
  const [one, two, three] = [candidate(1, 1), candidate(2, 2), candidate(3, 0)]
  const candidates = withFace([one, two, three], two, "skipped")
  const open = unmatchedOf({ candidates, kept: [] }, profile([1, 2, 3], [1]))
  assert.deepStrictEqual(open, [three])
  assert.deepStrictEqual(unmatchedOf({ candidates, kept: [id(3)] }, profile([1, 2, 3], [1])), [])
})

it("forgets photos that are gone, and knows where the others are now", () => {
  const compared = { candidates: [candidate(1, 1), candidate(2, 1)], kept: [] }
  const open = unmatchedOf(compared, profile([2, 3], []))
  assert.deepStrictEqual(
    open.map(({ id, photo }) => ({ id, photo })),
    [{ id: id(2), photo: 1 }],
  )
})

it("knows a photo that came after the last comparison", () => {
  assert.isTrue(isNew([{ id: id(1) }])(photo(2)))
  assert.isFalse(isNew([{ id: id(1) }])(photo(1)))
})
