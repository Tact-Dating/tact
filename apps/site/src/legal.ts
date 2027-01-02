import { privacy } from "../../mobile/src/legal/privacy.ts"
import { type Block, blocksOf, type Piece } from "../../mobile/src/legal/read.ts"
import { deleting } from "./deleting.ts"
import { type Html, html } from "./html.ts"

/** These texts exist in Polish and English only, like in the app. */
export const LEGAL_LANGUAGES = ["pl", "en"] as const
export type LegalLanguage = (typeof LEGAL_LANGUAGES)[number]

/** The pages with them, by folder. The stores know these addresses, so they can't change. */
export const LEGAL = { "privacy/": privacy, "delete-account/": deleting } as const
export type LegalPage = keyof typeof LEGAL
export const LEGAL_PAGES = Object.keys(LEGAL) as ReadonlyArray<LegalPage>

/** Which of the two someone reads whose page is in `language`. */
export const legalLanguageOf = (language: string): LegalLanguage =>
  language === "pl" ? "pl" : "en"

const shown = (pieces: ReadonlyArray<Piece>) =>
  pieces.map(({ text, strong, link }) =>
    link !== undefined
      ? html`<a href="${link}">${text}</a>`
      : strong
        ? html`<b>${text}</b>`
        : html`${text}`,
  )

const one = (block: Block): Html => {
  switch (block.kind) {
    case "title":
      return html`<h1>${block.text}</h1>`
    case "heading":
      return html`<h2>${block.text}</h2>`
    case "line":
      return html`<p>${shown(block.pieces)}</p>`
    case "point":
      return html`<li>${shown(block.pieces)}</li>`
    case "quote":
      return html`<blockquote>${shown(block.pieces)}</blockquote>`
    case "row":
      return html`<div class="row"><p>${shown(block.first)}</p><dl>${block.cells.map(
        ({ name, pieces }) => html`<div><dt>${name}</dt><dd>${shown(pieces)}</dd></div>`,
      )}</dl></div>`
  }
}

/** The title of a text, and all of it. */
export const legalText = (page: LegalPage, language: LegalLanguage) => {
  const blocks = blocksOf(LEGAL[page][language])
  const title = blocks[0]?.kind === "title" ? blocks[0].text : "Tact"
  const content = blocks.map((block, at) => {
    const starts = block.kind === "point" && blocks[at - 1]?.kind !== "point"
    const ends = block.kind === "point" && blocks[at + 1]?.kind !== "point"
    return html`${starts ? html`<ul>` : html``}${one(block)}${ends ? html`</ul>` : html``}
`
  })
  return { title, content }
}
