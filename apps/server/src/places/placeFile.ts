import { type FoundPlace, metersBetween, type Spot } from "@tact/api"

/**
 * The places of the whole world, in files that are read in small pieces. A file has a part of the
 * world, a patch is a part of a file, and in a patch the places are sorted by the words of their
 * names. `pack.ts` writes the files, the rest reads them.
 *
 * A file begins with where its patches are. A patch says where its pieces are. Both are remembered,
 * so most searches read one piece from each of the four patches around the middle of the map.
 */

/**
 * What the search uses now. Each time the places are made anew, they get a folder of their own, so
 * nothing changes for anybody until this says so.
 */
export const CURRENT = "current.json"
export interface Current {
  readonly folder: string
  readonly files: ReadonlyArray<string>
}

/** In degrees. A patch is about 55 by 35 kilometers in Warsaw. */
const FILE = 5
const PATCH = 0.5
/** What is in the names of the pieces for words that very many places have. */
const PART = 0.05
/** So many bytes at the beginning of a file are for its `Head`. */
export const HEAD_SIZE = 4096

/** Where something begins in the file, and its size. In bytes. */
export type Range = readonly [at: number, size: number]
/** The patches of a file. */
export type Head = Readonly<Record<string, Range>>
/**
 * The pieces of a patch, sorted. Each has everything from its first key up to the next piece.
 * If it has `onlyBest`, more names begin like this than it holds. Then it is followed by a piece for
 * each small part of the patch, called like "caf 12_7".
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
export const partKey = (key: string, { latitude, longitude }: Spot) =>
  `${key} ${Math.floor(latitude / PART)}_${Math.floor(longitude / PART)}`

/** Towns are looked up from everywhere, so they have a file of their own, with one patch. */
export const TOWNS = { file: "towns", patch: "0_0" }

/** Whoever is at the edge of a patch or a part also looks into the next ones. */
const around = ({ latitude, longitude }: Spot, size: number): ReadonlyArray<Spot> =>
  [-size / 2, size / 2].flatMap((y) =>
    [-size / 2, size / 2].map((x) => ({ latitude: latitude + y, longitude: longitude + x })),
  )

const isAscii = (text: string) => /^[ -~]*$/.test(text)

/** Small letters without accents, so that "zolw" finds "Żółw". */
const plain = (text: string) => {
  const small = text.toLowerCase().replace(/[’'`]/g, "")
  // Most names need no more, and this is what takes the longest.
  if (isAscii(small)) return small
  return small
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[łøđıßæœ]/g, (letter) => WHOLE[letter] ?? letter)
}
/** These aren't a letter with an accent, but people type them like one. */
const WHOLE: Record<string, string> = { ł: "l", ø: "o", đ: "d", ı: "i", ß: "ss", æ: "ae", œ: "oe" }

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
const MOST_TOWNS = 2

/** Reads a part of a file. Null if there is no such file, because nobody lives there. */
export type Read = <A>(file: string, range: Range, keep: boolean) => Promise<A | null>

const oneAfterAnother = (text: string) => {
  if (isAscii(text))
    return plain(` ${text}`)
      .replace(/[^a-z0-9]+/g, " ")
      .trimEnd()
  return wordsOf(text)
    .map((word) => ` ${word}`)
    .join("")
}
/** The words of the name and of the address, each with a space before it, and a "|" between both. */
export const searchText = (name: string, address: string) =>
  `${oneAfterAnother(name)}|${oneAfterAnother(address)}`

/** The others take so long that the files have the answer. */
export const isQuick = (entry: Entry) => isAscii(entry[0] + entry[1])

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
type Match = (words: string, wanted: ReadonlyArray<string>) => boolean
const exactly: Match = (words, wanted) => wanted.every((word) => words.includes(` ${word}`))

/** Whether the word begins like the wanted one, with one letter wrong, missing, extra or swapped. */
export const isAlmost = (word: string, wanted: string) => {
  let same = 0
  while (same < wanted.length && word[same] === wanted[same]) same++
  if (same === wanted.length) return true
  if (wanted.length < 4) return false
  const goesOn = (from: number, wantedFrom: number) =>
    word.startsWith(wanted.slice(wantedFrom), from)
  return (
    goesOn(same + 1, same + 1) ||
    goesOn(same + 1, same) ||
    goesOn(same, same + 1) ||
    (word[same] === wanted[same + 1] &&
      word[same + 1] === wanted[same] &&
      goesOn(same + 2, same + 2))
  )
}
const almost: Match = (words, wanted) => {
  const all = words.split(/[ |]+/)
  return wanted.every((each) => all.some((word) => isAlmost(word, each)))
}

const metersTo = ([, , latitude, longitude]: Entry, near: Spot) =>
  metersBetween({ latitude, longitude }, near)

/** `wanted` begins with a space, like the words do. */
const scoreOf = ({ entry, words }: Candidate, wanted: string, near: Spot) =>
  entry[4] +
  (words.startsWith(`${wanted}|`) ? 2 : 0) +
  (words.startsWith(wanted) ? 2 : 0) -
  // Every doubling of the distance counts the same, so of two with one name the closer one is first.
  Math.log2(1 + metersTo(entry, near) / 1_000)

/** The last piece that begins at the key or before it. */
const pieceFor = (patch: Patch, key: string) => patch.findLast(([first]) => first <= key)

const findInPatch = async (
  { file, patch }: { file: string; patch: string },
  read: Read,
  match: Match,
  letters: ReadonlyArray<string>,
  all: ReadonlyArray<string>,
  near?: Spot,
): Promise<ReadonlyArray<Candidate>> => {
  const head = await read<Head>(file, [0, HEAD_SIZE], true)
  const range = head?.[patch]
  const pieces = range && (await read<Patch>(file, range, true))
  if (!pieces) return []
  const byLength = [...(letters.length > 0 ? letters : all)].sort((a, b) => b.length - a.length)
  const choices = [...new Set(byLength.map(keyOf))]
    .flatMap((key) => {
      const piece = pieceFor(pieces, key)
      if (!piece) return []
      const parts =
        near && piece[3] ? new Set(around(near, PART).map((at) => partKey(key, at))) : null
      const close = parts ? pieces.filter(([first]) => parts.has(first)) : []
      // For one or two letters it has only the best.
      return [{ pieces: [piece, ...close], order: key.length < 3 ? 2 : (piece[3] ?? 0) }]
    })
    // "Restaurant" leads to too many, so rather look for the other word.
    .sort((a, b) => a.order - b.order)
  // The first word can be the street of a café, and streets don't lead to their cafés.
  for (const choice of choices.slice(0, 2)) {
    const entries = await Promise.all(
      choice.pieces.map(([, at, size]) => read<ReadonlyArray<Entry>>(file, [at, size], false)),
    )
    const found = entries
      .flatMap((some) => some ?? [])
      .map(candidate)
      .filter(({ entry, words }) => match(words, entry[5] ? letters : all))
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

const asWords = (words: ReadonlyArray<string>) => words.map((word) => ` ${word}`).join("")

const findClose = async (read: Read, match: Match, all: ReadonlyArray<string>, near: Spot) => {
  // In "Mostowa 1" the number is for the street. "4 Pokoje" is the name of a bar.
  const letters = all.filter((word) => !isNumber(word))
  const patches = new Map(
    around(near, PATCH)
      .map(patchOf)
      .map((each) => [`${each.file} ${each.patch}`, each]),
  )
  const found = await Promise.all(
    [...patches.values()].map((each) => findInPatch(each, read, match, letters, all, near)),
  )
  const wanted = asWords(letters)
  return best(
    found.flat().filter(({ entry }) => metersTo(entry, near) < TOO_FAR),
    MOST,
    (one) => scoreOf(one, wanted, near),
  )
}

const findTowns = async (read: Read, match: Match, all: ReadonlyArray<string>, most: number) =>
  best(await findInPatch(TOWNS, read, match, all, all), most, ({ entry }) => entry[4])

/** "Kafka Berlin" is a place called Kafka in Berlin, wherever the map is. */
const findInTown = async (read: Read, all: ReadonlyArray<string>) => {
  for (const size of [1, 2, 3]) {
    if (all.length <= size) break
    const name = asWords(all.slice(-size))
    const [town] = await findTowns(
      read,
      (words) => words.startsWith(`${name}|`),
      all.slice(-size),
      1,
    )
    if (town) return findClose(read, exactly, all.slice(0, -size), town.spot)
  }
  return []
}

/** What is close to the middle of the map comes first, then a few from farther away. */
export const findIn = async (
  readOnce: Read,
  text: string,
  near: Spot,
): Promise<ReadonlyArray<FoundPlace>> => {
  // The names of streets in the files don't have it.
  const all = wordsOf(text.replace(/^\s*(ulica|ul\.?)\s+/i, ""))
  if (all.length === 0) return []
  // Looking for typing mistakes takes the same pieces again.
  const pieces = new Map<string, Promise<unknown>>()
  const read: Read = <A>(file: string, range: Range, keep: boolean) => {
    const key = `${file} ${range[0]}`
    const piece = pieces.get(key) ?? readOnce(file, range, keep)
    pieces.set(key, piece)
    return piece as Promise<A | null>
  }
  const beginsWith: Match = (words) => words.startsWith(asWords(all))
  const [close, towns, inTown] = await Promise.all([
    findClose(read, exactly, all, near),
    findTowns(read, beginsWith, all, MOST_TOWNS),
    findInTown(read, all),
  ])
  const far = [...towns, ...inTown.slice(0, MOST / 2)]
  const found = [...close.slice(0, MOST - far.length), ...far]
  const once = new Map(found.map((one) => [`${one.name}\n${one.address}`, one]))
  return once.size > 0 ? [...once.values()] : findClose(read, almost, all, near)
}
