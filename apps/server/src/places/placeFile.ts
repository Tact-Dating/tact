import { type FoundPlace, metersBetween, type Spot } from "@tact/api"

/**
 * The places of the whole world, in files that are read in small pieces. A file has a part of the
 * world, a patch is a part of a file, and in a patch the places are sorted by the words of their
 * names. `pack.ts` writes the files, the rest reads them.
 *
 * A file begins with where its patches are. A patch says where its pieces are. Both are remembered,
 * so most searches read one piece from each of the four patches around the middle of the map.
 */

/** In degrees. A patch is about 55 by 35 kilometers in Warsaw. */
const FILE = 5
const PATCH = 0.5
/** So many bytes at the beginning of a file are for its `Head`. */
export const HEAD_SIZE = 4096

/** Where something begins in the file, and its size. In bytes. */
export type Range = readonly [at: number, size: number]
/** The patches of a file. */
export type Head = Readonly<Record<string, Range>>
/**
 * The pieces of a patch, sorted. Each has everything from its first key up to the next piece.
 * If it has `onlyBest`, more names begin like this than it holds.
 */
export type Patch = ReadonlyArray<readonly [firstKey: string, ...Range, onlyBest?: 1]>
/** A place or a street. Bigger `weight` comes first. */
export type Entry = readonly [
  name: string,
  address: string,
  latitude: number,
  longitude: number,
  weight: number,
  isStreet: 0 | 1,
  /** What `searchText` says, if it takes long to work out. */
  searched?: string,
]

/** The file and the patch that a point is in. */
export const patchOf = ({ latitude, longitude }: Spot) => {
  const south = Math.floor(latitude / FILE)
  const west = Math.floor(longitude / FILE)
  const y = Math.floor((latitude - south * FILE) / PATCH)
  const x = Math.floor((longitude - west * FILE) / PATCH)
  return { file: `${south}_${west}`, patch: `${y}_${x}` }
}
/** Towns are looked up from everywhere, so they have a file of their own, with one patch. */
export const TOWNS = { file: "towns", patch: "0_0" }

/** Whoever is at the edge of a patch also looks into the next one. */
const patchesAround = ({ latitude, longitude }: Spot) => {
  const half = PATCH / 2
  return [-half, half].flatMap((y) =>
    [-half, half].map((x) => patchOf({ latitude: latitude + y, longitude: longitude + x })),
  )
}

/** Small letters without accents, so that "zolw" finds "Żółw". */
const plain = (text: string) => {
  const small = text.toLowerCase().replace(/[’'`]/g, "")
  // Most names need no more, and this is what takes the longest.
  if (isEasy(small)) return small
  return small.normalize("NFD").replace(/\p{M}/gu, "").replace(/ł/g, "l")
}

/** Some names have a Cyrillic letter in a Latin word that looks the same. */
const CYRILLIC = "асеорхук"
const LATIN = "aceopxyk"
const inOneScript = (word: string) =>
  /[a-z]/.test(word)
    ? word.replace(/[асеорхук]/g, (letter) => LATIN[CYRILLIC.indexOf(letter)] ?? letter)
    : word

/** These are written without spaces. */
const NO_SPACES =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u
const segmenter = new Intl.Segmenter("en", { granularity: "word" })
const apart = (word: string) =>
  NO_SPACES.test(word) ? [...segmenter.segment(word)].map(({ segment }) => segment) : [word]

export const wordsOf = (text: string): ReadonlyArray<string> =>
  (plain(text).match(/[\p{L}\p{N}]+/gu) ?? []).flatMap(apart).map(inOneScript)

export const isNumber = (word: string) => /^\d/.test(word)

/** Words are looked up by how they begin. */
export const keyOf = (word: string) => word.slice(0, 3)

/** What lies farther away than this from the middle of the map isn't what they look for. */
const TOO_FAR = 60_000
const MOST = 8
/** Of these, so that a street called like a town far away stays first. */
const MOST_TOWNS = 2

/** Reads a part of a file. Null if there is no such file, because nobody lives there. */
export type Read = <A>(file: string, range: Range, keep: boolean) => Promise<A | null>

/** The words of the name and of the address, each with a space before it, and a "|" between both. */
export const searchText = (name: string, address: string) =>
  [name, address]
    .map((text) =>
      wordsOf(text)
        .map((word) => ` ${word}`)
        .join(""),
    )
    .join("|")
/** Only these are quick. */
export const isEasy = (text: string) => /^[ -~]*$/.test(text)

/** A line of a piece, ready to be compared. */
interface Candidate {
  readonly entry: Entry
  readonly words: string
}
const candidate = (entry: Entry): Candidate => ({
  entry,
  words: entry[6] ?? searchText(entry[0], entry[1]),
})

/** Every word has to be in it. The last ones can be unfinished. */
const has = (words: string, wanted: ReadonlyArray<string>) =>
  wanted.every((word) => words.includes(` ${word}`))

const metersTo = ([, , latitude, longitude]: Entry, near: Spot) =>
  metersBetween({ latitude, longitude }, near)

/** `wanted` begins with a space, like the words do. */
const scoreOf = ({ entry, words }: Candidate, wanted: string, near: Spot) =>
  entry[4] +
  (words.startsWith(`${wanted}|`) ? 2 : 0) +
  (words.startsWith(wanted) ? 2 : 0) -
  Math.min(metersTo(entry, near) / 5_000, 2)

/** The last piece that begins at the key or before it. */
const pieceFor = (patch: Patch, key: string) => patch.findLast(([first]) => first <= key)

const findInPatch = async (
  { file, patch }: { file: string; patch: string },
  read: Read,
  letters: ReadonlyArray<string>,
  all: ReadonlyArray<string>,
): Promise<ReadonlyArray<Candidate>> => {
  const head = await read<Head>(file, [0, HEAD_SIZE], true)
  const range = head?.[patch]
  const pieces = range && (await read<Patch>(file, range, true))
  if (!pieces) return []
  const byLength = [...(letters.length > 0 ? letters : all)].sort((a, b) => b.length - a.length)
  const choices = [...new Set(byLength.map(keyOf))]
    .flatMap((key) => {
      const piece = pieceFor(pieces, key)
      // For one or two letters it has only the best.
      return piece ? [{ piece, order: key.length < 3 ? 2 : (piece[3] ?? 0) }] : []
    })
    // "Restaurant" leads to too many, so rather look for the other word.
    .sort((a, b) => a.order - b.order)
  // The first word can be the street of a café, and streets don't lead to their cafés.
  for (const [, at, size] of new Set(choices.slice(0, 2).map(({ piece }) => piece))) {
    const entries = (await read<ReadonlyArray<Entry>>(file, [at, size], false)) ?? []
    const found = entries
      .map(candidate)
      .filter(({ entry, words }) => has(words, entry[5] ? letters : all))
    if (found.length > 0) return found
  }
  return []
}

/** Without the same name at the same address again. */
const best = (
  candidates: ReadonlyArray<Candidate>,
  most: number,
  score: (one: Candidate) => number,
) => {
  const byWords = new Map<string, Entry>()
  const sorted = candidates
    .map((one) => ({ ...one, score: score(one) }))
    .sort((a, b) => b.score - a.score)
  for (const { entry, words } of sorted) {
    if (byWords.size === most) break
    if (!byWords.has(words)) byWords.set(words, entry)
  }
  return [...byWords.values()].map(([name, address, latitude, longitude]) => ({
    name,
    address,
    spot: { latitude, longitude },
  }))
}

export const findIn = async (
  read: Read,
  text: string,
  near: Spot,
): Promise<ReadonlyArray<FoundPlace>> => {
  // The names of streets in the files don't have it.
  const all = wordsOf(text.replace(/^\s*(ulica|ul\.?)\s+/i, ""))
  if (all.length === 0) return []
  // In "Mostowa 1" the number is for the street. "4 Pokoje" is the name of a bar.
  const letters = all.filter((word) => !isNumber(word))
  const [towns, ...around] = await Promise.all(
    [TOWNS, ...patchesAround(near)].map((patch) => findInPatch(patch, read, letters, all)),
  )
  const wanted = letters.map((word) => ` ${word}`).join("")
  const close = best(
    around.flat().filter(({ entry }) => metersTo(entry, near) < TOO_FAR),
    MOST,
    (one) => scoreOf(one, wanted, near),
  )
  const far = best(
    (towns ?? []).filter(({ words }) => words.startsWith(wanted)),
    MOST_TOWNS,
    ({ entry }) => entry[4],
  )
  return [...close.slice(0, MOST - far.length), ...far]
}
