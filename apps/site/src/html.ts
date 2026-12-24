/** Text that is already safe to put into a page. */
export class Html {
  readonly text: string
  constructor(text: string) {
    this.text = text
  }
}

const escapes: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }

/** Curly apostrophes, no line that ends with a single letter, like "w" in Polish, and none that starts with a dash. */
const typeset = (text: string) =>
  text
    .replaceAll("'", "’")
    .replace(/(?<=^|[\s\u00a0(„«])(\p{L}) (?=\S)/gu, "$1\u00a0")
    .replaceAll(" —", "\u00a0—")

const toText = (value: string | Html | readonly Html[]): string =>
  typeof value === "string"
    ? typeset(value).replace(/[&<>"]/g, (sign) => escapes[sign] ?? sign)
    : value instanceof Html
      ? value.text
      : value.map((part) => part.text).join("")

/** Everything put into it is escaped, unless it came from `html` itself. */
export const html = (
  parts: TemplateStringsArray,
  ...values: readonly (string | Html | readonly Html[])[]
) =>
  new Html(
    parts.reduce((page, part, i) => {
      const value = values[i - 1]
      return page + (value === undefined ? "" : toText(value)) + part
    }),
  )
