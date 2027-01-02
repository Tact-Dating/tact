/** Some words of a line. `link` is another text of ours, or an address. */
export interface Piece {
  readonly text: string
  readonly strong?: true
  readonly link?: string
}

export type Block =
  | { readonly kind: "title"; readonly text: string }
  | { readonly kind: "heading"; readonly text: string }
  | { readonly kind: "line"; readonly pieces: ReadonlyArray<Piece> }
  | { readonly kind: "point"; readonly pieces: ReadonlyArray<Piece> }
  | { readonly kind: "quote"; readonly pieces: ReadonlyArray<Piece> }
  /** One row of a table. Nobody can read four columns on a phone, so each cell has its name. */
  | {
      readonly kind: "row"
      readonly first: ReadonlyArray<Piece>
      readonly cells: ReadonlyArray<{
        readonly name: string
        readonly pieces: ReadonlyArray<Piece>
      }>
    }

const MARKS = /\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)]+)\)/g

export const piecesOf = (line: string): ReadonlyArray<Piece> => {
  const pieces: Array<Piece> = []
  let end = 0
  for (const match of line.matchAll(MARKS)) {
    const [all, strong, text, link] = match
    if (match.index > end) pieces.push({ text: line.slice(end, match.index) })
    if (strong !== undefined) pieces.push({ text: strong, strong: true })
    else if (text !== undefined && link !== undefined) pieces.push({ text, link })
    end = match.index + all.length
  }
  if (end < line.length) pieces.push({ text: line.slice(end) })
  return pieces
}

const cellsOf = (line: string) =>
  line
    .slice(1, -1)
    .split("|")
    .map((cell) => cell.trim())

/** A first cell can be long, so only what it starts with stands out. */
const withStrongStart = (cell: string): ReadonlyArray<Piece> => {
  const pieces = piecesOf(cell)
  const [first, ...rest] = pieces
  if (first === undefined || first.strong || first.link !== undefined) return pieces
  const end = first.text.search(/: |\. \p{Lu}| \(/u)
  const start: Piece = { text: end < 0 ? first.text : first.text.slice(0, end), strong: true }
  return [start, ...(end < 0 ? [] : [{ text: first.text.slice(end) }]), ...rest]
}

/** Reads the little Markdown that our texts are written in, where every line stands for itself. */
export const blocksOf = (text: string): ReadonlyArray<Block> => {
  const blocks: Array<Block> = []
  let names: ReadonlyArray<string> | null = null
  for (const line of text.split("\n")) {
    if (!line.startsWith("|")) names = null
    if (/^>?\s*$/.test(line) || line.startsWith("| ---")) continue
    if (line.startsWith("# ")) blocks.push({ kind: "title", text: line.slice(2) })
    else if (line.startsWith("## ")) blocks.push({ kind: "heading", text: line.slice(3) })
    else if (line.startsWith("- ")) blocks.push({ kind: "point", pieces: piecesOf(line.slice(2)) })
    else if (line.startsWith("> ")) blocks.push({ kind: "quote", pieces: piecesOf(line.slice(2)) })
    else if (!line.startsWith("|")) blocks.push({ kind: "line", pieces: piecesOf(line) })
    else if (names === null) names = cellsOf(line)
    else {
      const [first = "", ...rest] = cellsOf(line)
      const cells = rest.map((cell, at) => ({
        name: names?.[at + 1] ?? "",
        pieces: piecesOf(cell),
      }))
      blocks.push({ kind: "row", first: withStrongStart(first), cells })
    }
  }
  return blocks
}

const plain = (pieces: ReadonlyArray<Piece>) =>
  pieces
    .map(({ text, link }) =>
      link?.startsWith("https:") && !link.includes(text) ? `${text} (${link})` : text,
    )
    .join("")

/** For a file, a letter or a printer. */
export const plainText = (blocks: ReadonlyArray<Block>) =>
  blocks
    .map((block) => {
      if (block.kind === "title" || block.kind === "heading") return block.text
      if (block.kind === "point") return `- ${plain(block.pieces)}`
      if (block.kind !== "row") return plain(block.pieces)
      const cells = block.cells.map(({ name, pieces }) => `${name}: ${plain(pieces)}`)
      return [plain(block.first), ...cells].join("\n")
    })
    .join("\n\n")
