/** Hardly ever the start of a sentence after a missing space. */
const ENDINGS =
  "com|net|org|info|biz|app|dev|xyz|site|online|shop|store|page|link|club|live|top|vip|click|website|space|fun|pro|pl|ua|ru|by|eu|uk|cz|sk|fr|nl|ch|at|tv|cc|gg|ly|gl|io|ai|рф|укр|бел|example"
/** Also words, so they need something after them: "t.me/anna", but not "ok.me". */
const WORDS = "me|to|co|de|es|it|be|is|in|no|so|do|us|la|id|im"

const LINK = new RegExp(
  [
    // "mailto:" and "javascript:" open nothing here.
    String.raw`https?:\/\/[^\s<>]+`,
    String.raw`(?<![\p{L}\p{N}@.-])www\.[^\s<>]+`,
    String.raw`(?<![\p{L}\p{N}@._/-])(?:[\p{L}\p{N}-]+\.)+(?:(?:${ENDINGS})(?![\p{L}\p{N}-]|\.[\p{L}\p{N}])(?::\d+)?(?:[/?#][^\s<>]*)?|(?:${WORDS})[/?#][^\s<>]+)`,
  ].join("|"),
  "giu",
)

export interface Link {
  /** As it stands in the text. */
  readonly text: string
  readonly url: string
  /** Whose page it is. Whatever comes before an "@" is only there to look like another one. */
  readonly host: string
  readonly rest: string
  /** Its letters only look like those of another address. */
  readonly imitates: boolean
}

/** Cyrillic letters that look the same as Latin ones. */
const LOOK_LATIN = /^[асеорхуіјѕԁӏһԛԝ\d-]*[асеорхуіјѕԁӏһԛԝ][асеорхуіјѕԁӏһԛԝ\d-]*$/u

const imitates = (host: string) =>
  host
    .split(".")
    .some(
      (part) =>
        LOOK_LATIN.test(part) ||
        (/\p{Script=Latin}/u.test(part) && /[\p{Script=Cyrillic}\p{Script=Greek}]/u.test(part)),
    )

const read = (found: string): Link => {
  // The sentence goes on after it, or it stands in brackets.
  const bare = found.replace(/[.,;:!?'"”»…]+$/u, "")
  const text = bare.includes("(") ? bare : bare.replace(/\)+[.,;:!?]*$/, "")
  const isWhole = /^https?:\/\//i.test(text)
  const [, address = "", rest = ""] =
    text.replace(/^https?:\/\//i, "").match(/^([^/?#\\]*)(.*)$/su) ?? []
  const host = address.slice(address.lastIndexOf("@") + 1).toLowerCase()
  return { text, url: isWhole ? text : `https://${text}`, host, rest, imitates: imitates(host) }
}

export const linksIn = (text: string): ReadonlyArray<Link> =>
  [...text.matchAll(LINK)].map(([found]) => read(found)).filter(({ host }) => host !== "")

/** The text in pieces, so that its links can be pressed. */
export const withLinks = (text: string): ReadonlyArray<string | Link> => {
  const pieces: Array<string | Link> = []
  let at = 0
  for (const link of linksIn(text)) {
    const start = text.indexOf(link.text, at)
    if (start > at) pieces.push(text.slice(at, start))
    pieces.push(link)
    at = start + link.text.length
  }
  if (at < text.length) pieces.push(text.slice(at))
  return pieces
}
