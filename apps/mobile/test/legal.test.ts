import { Language } from "@tact/api"
import { assert, describe, it } from "vitest"
import { privacy } from "../src/legal/privacy.ts"
import { type Block, blocksOf, type Piece, piecesOf, plainText } from "../src/legal/read.ts"
import { terms } from "../src/legal/terms.ts"
import { textsOf } from "../src/texts/languages.ts"

const all = {
  "terms pl": terms.pl,
  "terms en": terms.en,
  "privacy pl": privacy.pl,
  "privacy en": privacy.en,
}

const piecesIn = (block: Block) =>
  block.kind === "title" || block.kind === "heading"
    ? [{ text: block.text }]
    : block.kind === "row"
      ? [...block.first, ...block.cells.flatMap(({ pieces }) => pieces)]
      : block.pieces

describe("the terms and the privacy policy", () => {
  it.each(Object.entries(all))("have no marks left in %s", (_name, text) => {
    const blocks = blocksOf(text)
    assert.strictEqual(blocks[0]?.kind, "title")
    for (const { text } of blocks.flatMap(piecesIn)) {
      assert.match(text, /\S/)
      assert.notMatch(text, /\*\*|\]\(|^[#>|]|\\/)
    }
  })

  it.each(Object.entries(all))("lead somewhere with every link in %s", (_name, text) => {
    for (const { link } of blocksOf(text).flatMap(piecesIn) as ReadonlyArray<{ link?: string }>) {
      if (link !== undefined) assert.match(link, /^(https:\/\/|mailto:|terms$|privacy$)/)
    }
  })

  it("have the same parts in both languages", () => {
    const kinds = (text: string) => blocksOf(text).map(({ kind }) => kind)
    assert.deepStrictEqual(kinds(terms.pl), kinds(terms.en))
    assert.deepStrictEqual(kinds(privacy.pl), kinds(privacy.en))
  })

  it("name every cell of a table", () => {
    const rows = blocksOf("| Data | Why |\n| --- | --- |\n| **Name** | To show it |")
    const cells = [{ name: "Why", pieces: [{ text: "To show it" }] }]
    assert.deepStrictEqual(rows, [{ kind: "row", first: [{ text: "Name", strong: true }], cells }])
    assert.strictEqual(plainText(rows), "Name\nWhy: To show it")
  })

  it("let a long first cell stand out only where it starts", () => {
    const [row] = blocksOf("| Who | Why |\n| --- | --- |\n| Some sp. z o.o. (SMS), here | Texts |")
    const first: ReadonlyArray<Piece> = [
      { text: "Some sp. z o.o.", strong: true },
      { text: " (SMS), here" },
    ]
    assert.deepStrictEqual(row?.kind === "row" && row.first, first)
  })

  it.each(Language.literals)("are both linked from sign-in in %s", (language) => {
    const links = piecesOf(textsOf[language].signIn.terms).flatMap(({ link }) => link ?? [])
    assert.deepStrictEqual(links, ["terms", "privacy"])
  })
})
