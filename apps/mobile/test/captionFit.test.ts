import { Badge, DateIdea, Drinking, HereFor, Language, Sign, Taste } from "@tact/api"
import { assert, describe, it } from "vitest"
import { textsOf } from "../src/texts/languages.ts"
import { longestOf, sizeToFit, widthOf } from "../src/ui/captionFit.ts"
import { cellWidths, linesOf } from "../src/ui/cellWidth.ts"

/** Smaller words are hard to read. */
const READABLE = 11

const all = <Each extends string>(
  { literals }: { readonly literals: ReadonlyArray<Each> },
  words: Readonly<Record<Each, string>>,
) => literals.map((each) => words[each])

describe.each([360, 390])("words under drawings on a screen %s wide", (screen) => {
  it.each(Language.literals)("never break in %s", (language) => {
    const texts = textsOf[language]
    const check = (words: string, room: number, size: number, lines = 2) => {
      const fits = sizeToFit(words, room, size, lines)
      assert.isAtLeast(fits, READABLE, `"${words}" is too long for ${Math.round(room)} points`)
    }
    const tastes = all(Taste, texts.attracts.tastes)
    const badges = all(Badge, texts.badges.names)

    // To pick: two in a row for what they hope for, three for the others.
    const tile = (columns: number) => (screen - 48 - (columns - 1) * 10) / columns - 12
    for (const words of all(HereFor, texts.hereFor.options)) {
      check(words, tile(2), 15)
    }
    for (const words of [...tastes, ...badges]) check(words, tile(3), 15)

    // On the last page of a profile, next to the two longest others.
    const inRow = (options: ReadonlyArray<string>) => {
      const longest = options.toSorted((a, b) => longestOf(b, 2) - longestOf(a, 2))
      for (const words of options) {
        const row = [words, ...longest.filter((each) => each !== words)].slice(0, 3)
        const lines = linesOf(row, screen - 60)
        cellWidths(row, screen - 60, 3, lines).forEach((width, at) => {
          check(row[at] ?? "", width - 4, 14, lines)
        })
      }
    }
    inRow(tastes)
    inRow(badges)
    inRow([...all(Drinking, texts.feed.drinking), "EN, PL, UK", texts.basics.centimeters(188)])
    inRow([...all(Sign, texts.basics.signs), "EN, PL, UK", texts.basics.centimeters(188)])
    for (const words of all(DateIdea, texts.dates.ideas)) {
      check(words, (screen - 48 - 18) / 4 - 4, 14, 1)
    }
  })
})

it("gives a word the room of its row before it makes it smaller", () => {
  const word = "Любознательность"
  const [alone = 0] = cellWidths([word], 330, 3, 2)
  assert.strictEqual(sizeToFit(word, alone - 4, 14), 14)
  const [wide = 0, humor = 0, music = 0] = cellWidths([word, "Humor", "Good music"], 330, 3, 2)
  assert.strictEqual(sizeToFit(word, wide - 4, 14), 14)
  assert.isAbove(humor, 50)
  assert.isAtMost(wide + humor + music, 330)
  assert.deepStrictEqual(cellWidths(["Humor", "Dancing"], 330, 3, 2), [110, 110])
})

it("counts the lines that all words together need", () => {
  assert.strictEqual(longestOf("Photos after a match", 2), widthOf("Photos after "))
  assert.strictEqual(longestOf("Photos after a match", 1), widthOf("Photos after a match"))
})

it("thinks of people who read larger letters", () => {
  const word = "Curiosity"
  assert.strictEqual(sizeToFit(word, 90, 15), 15)
  assert.isBelow(sizeToFit(word, 90, 15, 2, 2), 10)
})

it("knows how wide all letters of the captions are", () => {
  const unknown = widthOf("\u{1F415}")
  for (const language of Language.literals) {
    const { attracts, badges, basics, dates, feed, hereFor } = textsOf[language]
    const words = [attracts.tastes, badges.names, basics.signs, dates.ideas, feed.drinking]
    for (const letter of [...words, hereFor.options]
      .flatMap((each) => Object.values(each))
      .join(""))
      assert.notStrictEqual(widthOf(letter), unknown, letter)
  }
})
