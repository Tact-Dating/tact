import { captionAt, isBetweenCaptions } from "@tact/api"
import { assert, it } from "vitest"
import { cleanCaptions } from "../src/video/captions.ts"

const captions = [
  { text: "one", from: 1, to: 2 },
  { text: "two", from: 2.5, to: 4 },
]

it("shows a caption until the next one, or a moment longer", () => {
  const at = (seconds: number) => captionAt(captions, seconds)?.text ?? null
  assert.isNull(at(0.5))
  assert.strictEqual(at(1), "one")
  assert.strictEqual(at(2.4), "one")
  assert.strictEqual(at(2.5), "two")
  assert.strictEqual(at(4.9), "two")
  assert.isNull(at(5))
  assert.isNull(captionAt([], 1))
})

it("keeps the paper from the first words to the last", () => {
  const pause = [...captions, { text: "three", from: 9, to: 10 }]
  const at = (seconds: number) => isBetweenCaptions(pause, seconds)
  assert.deepStrictEqual([0.9, 1, 7, 10.9, 11].map(at), [false, true, true, true, false])
  assert.isNull(captionAt(pause, 7))
  assert.isFalse(isBetweenCaptions([], 1))
})

it("saves no empty lines, and nothing after the longest video", () => {
  const lines = [
    { text: "  hi\n there ", from: 0, to: 1 },
    { text: "  ", from: 1, to: 2 },
    { text: "end", from: 29, to: 30.2 },
  ]
  assert.deepStrictEqual(cleanCaptions(lines), [
    { text: "hi there", from: 0, to: 1 },
    { text: "end", from: 29, to: 30 },
  ])
})
