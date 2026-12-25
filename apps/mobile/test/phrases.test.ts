import { assert, describe, it } from "vitest"
import { bestHeard, type Piece, phrasesOf, phrasesOfText, textOf } from "../src/speech/phrases.ts"

/** Words of half a second each, one right after the other. */
const spoken = (text: string, start = 0): Piece[] =>
  (text.match(/\s*\S+/g) ?? []).map((word, at) => ({
    text: word,
    from: start + at / 2,
    to: start + at / 2 + 0.5,
  }))

describe("phrases", () => {
  it("end with a sentence", () => {
    assert.deepStrictEqual(phrasesOf(spoken("Cześć! Lubię długie spacery.")), [
      { text: "Cześć!", from: 0, to: 0.5 },
      { text: "Lubię długie spacery.", from: 0.5, to: 2 },
    ])
  })

  it("end with a pause", () => {
    assert.deepStrictEqual(phrasesOf([...spoken("so well"), ...spoken(" let's see", 3)]), [
      { text: "so well", from: 0, to: 1 },
      { text: "let's see", from: 3, to: 4 },
    ])
  })

  it("fit in two lines, and lose no word", () => {
    const text =
      "I would like to meet someone who laughs a lot and does not mind the rain in autumn"
    const phrases = phrasesOf(spoken(text))
    assert.isAbove(phrases.length, 1)
    for (const phrase of phrases) assert.isAtMost(phrase.text.length, 42)
    assert.strictEqual(textOf(phrases), text)
  })

  it("keep a comma and a full stop without a time at their word", () => {
    const [one, two] = spoken("Well then")
    const without = (text: string): Piece => ({ text, from: null, to: null })
    assert.deepStrictEqual(phrasesOf([one, without(","), two, without(".")].filter((p) => !!p)), [
      { text: "Well, then.", from: 0, to: 1 },
    ])
  })

  it("are none when nobody speaks", () => {
    assert.deepStrictEqual(phrasesOf([]), [])
    assert.deepStrictEqual(phrasesOf([{ text: " ", from: 0, to: 1 }]), [])
  })

  it("take up the whole video when someone types them", () => {
    const phrases = phrasesOfText("Hi, I'm Ola.\nlong walks and\n\nbad jokes ", 10)
    assert.deepStrictEqual(
      phrases.map(({ text }) => text),
      ["Hi, I'm Ola.", "long walks and", "bad jokes"],
    )
    assert.strictEqual(phrases[0]?.from, 0)
    assert.strictEqual(phrases[1]?.from, phrases[0]?.to)
    assert.closeTo(phrases[2]?.to ?? 0, 10, 0.001)
    assert.deepStrictEqual(phrasesOfText("  ", 10), [])
  })

  it("come from the language that fits, or not at all", () => {
    const heard = (text: string, sure: number | null) =>
      spoken(text).map((piece) => ({ ...piece, sure }))
    const right = heard("Lubię długie spacery", 0.9)
    const wrong = heard("Lube the dog space", 0.3)
    assert.deepStrictEqual(bestHeard([wrong, right]), right)
    assert.deepStrictEqual(bestHeard([[], right]), right)
    assert.deepStrictEqual(bestHeard([wrong]), [])
    assert.deepStrictEqual(bestHeard([heard("no idea", null)]), [])
    assert.deepStrictEqual(bestHeard([]), [])
  })
})
