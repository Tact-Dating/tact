import { gzipSync } from "node:zlib"
import { metersBetween, type Spot } from "@tact/api"
import {
  type Entry,
  HEAD_SIZE,
  isNumber,
  isQuick,
  keyOf,
  type Patch,
  partKey,
  patchOf,
  type Range,
  searchText,
  wordsOf,
} from "./placeFile.ts"

/** What `scripts/places/fetch.py` writes, one line for each. */
export type PlaceRow = readonly [
  name: string,
  kind: string,
  /** How likely it is that the place exists, up to 1. */
  sure: number,
  street: string,
  city: string,
  country: string,
  latitude: number,
  longitude: number,
]

/** The kinds that people most often mean. */
const FIRST = new Set(["food_and_drink", "arts_and_entertainment"])
/** Between a café and a shop with the same word. */
const STREET_WEIGHT = 1.3
/**
 * So many entries for one or two letters, and for three. More would take the server too long. If a
 * patch has very many for three letters, each small part of it gets its own.
 */
const BEST = 60
const BEST_OF_THREE = 100
const BEST_OF_PART = 250
/** From here on. */
const VERY_MANY = 500
/** A piece gets more keys until it has so many entries. */
const FULL = 150
/** The same name this close by is the same place twice. In meters. */
const SAME = 200
/** A street or a town with fewer places can be a typing mistake. */
const STREET_PLACES = 2
const TOWN_PLACES = 40

/** What a company adds to its name for the register. */
const tidyName = (name: string) =>
  name
    .replace(/[\s,]+sp(\.|ółka)?\s*z\s*o\.?\s*o\.?(\s*sp\.?\s*k\.?)?\s*$/i, "")
    .replace(/\s+/g, " ")
    .trim() || name

const capitals = (text: string) =>
  text
    .toLowerCase()
    .replace(/(^|[\s-])(\p{L})/gu, (_, before, letter) => before + letter.toUpperCase())

const isLoud = (text: string) => /\p{Lu}{4}/u.test(text) && text === text.toUpperCase()

/** Some places have the English name of the city. */
const tidyCity = (city: string) =>
  city === "Warsaw" ? "Warszawa" : isLoud(city) ? capitals(city) : city

/** "ul. Wilcza 8" and "ulica Wilcza 8" are "Wilcza 8". An avenue or a square keeps its word. */
const tidyStreet = (street: string) => {
  const short = street
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(ulica|ul\.?)\s+/i, "")
  return isLoud(short) ? capitals(short) : short
}

const NUMBER = String.raw`\d+\s?\p{L}?(\s?[-/]\s?\d+\s?\p{L}?)?`
/** "Wilcza 8" and "8 Wilcza" are in "Wilcza". Null if there is no such name in the address. */
const streetIn = (address: string) => {
  const part = address.split(",").find((each) => /\p{L}{3}/u.test(each))
  if (part === undefined) return null
  const whole = part.trim()
  const before = whole.replace(new RegExp(String.raw`\s${NUMBER}$`, "u"), "")
  const name = before === whole ? whole.replace(new RegExp(`^${NUMBER}\\s`, "u"), "") : before
  return name.length < 60 && !isNumber(name.slice(-1)) ? name.trim() : null
}

const group = <A>(all: Iterable<A>, keyOf: (one: A) => string | null) => {
  const groups = new Map<string, Array<A>>()
  for (const one of all) {
    const key = keyOf(one)
    if (key === null) continue
    const others = groups.get(key)
    if (others) others.push(one)
    else groups.set(key, [one])
  }
  return groups
}

const spotOf = (row: PlaceRow): Spot => ({ latitude: row[6], longitude: row[7] })

const withoutDoubles = (places: ReadonlyArray<PlaceRow>) =>
  [...group(places, ([name]) => wordsOf(name).join(" ")).values()].flatMap((same) => {
    const kept: Array<PlaceRow> = []
    for (const place of same.sort((a, b) => b[2] - a[2])) {
      if (!kept.some((other) => metersBetween(spotOf(other), spotOf(place)) < SAME)) {
        kept.push(place)
      }
    }
    return kept
  })

/** One place in the wrong country doesn't move it. */
const middleOf = (places: ReadonlyArray<PlaceRow>) => {
  const middle = (all: ReadonlyArray<number>) =>
    [...all].sort((a, b) => a - b)[all.length >> 1] as number
  return [middle(places.map((each) => each[6])), middle(places.map((each) => each[7]))] as const
}

const entriesOf = (rows: ReadonlyArray<PlaceRow>): ReadonlyArray<Entry> => {
  const places = withoutDoubles(rows)
  const entries = places.map(
    ([name, kind, sure, street, city, , latitude, longitude]): Entry => [
      name,
      [street, city].filter((part) => part !== "").join(", "),
      latitude,
      longitude,
      Math.round((sure + (FIRST.has(kind) ? 1 : 0)) * 100) / 100,
      0,
    ],
  )
  const streets = group(places, ([, , , address, city]) => {
    const street = streetIn(address)
    return street && searchText(street, city)
  })
  for (const all of streets.values()) {
    if (all.length < STREET_PLACES) continue
    const [, , , address, city] = all[0] as PlaceRow
    const street = streetIn(address) as string
    // The one in the middle is on the street itself.
    const [, , , , , , latitude, longitude] = all[all.length >> 1] as PlaceRow
    entries.push([street, city, latitude, longitude, STREET_WEIGHT, 1])
  }
  return entries
}

/** Works out now what the server would need too long for. */
const prepared = (entry: Entry): Entry => {
  const [name, address, latitude, longitude, weight, isStreet] = entry
  return isQuick(entry)
    ? entry
    : [name, address, latitude, longitude, weight, isStreet, searchText(name, address)]
}

/** Puts one file together. */
const writer = () => {
  const parts: Array<Uint8Array> = []
  let size = HEAD_SIZE
  const head: Record<string, Range> = {}
  const add = (part: unknown): Range => {
    const bytes = gzipSync(JSON.stringify(part))
    parts.push(bytes)
    size += bytes.length
    return [size - bytes.length, bytes.length]
  }

  const addPatch = (name: string, all: ReadonlyArray<Entry>) => {
    const entries = all.map(prepared)
    const byKey = new Map<string, Set<Entry>>()
    for (const entry of entries) {
      for (const word of wordsOf(entry[0])) {
        for (const key of [word.slice(0, 2), keyOf(word)]) {
          const others = byKey.get(key)
          if (others) others.add(entry)
          else byKey.set(key, new Set([entry]))
        }
      }
    }
    const patch: Array<Patch[number]> = []
    let first: string | null = null
    let piece = new Set<Entry>()
    const finish = () => {
      if (first !== null) patch.push([first, ...add([...piece])])
      first = null
      piece = new Set()
    }
    for (const key of [...byKey.keys()].sort()) {
      const all = [...(byKey.get(key) as Set<Entry>)]
      const isShort = key.length < 3
      // Whoever has typed only two letters wants to see something, but a name can be that short.
      const isWhole = (entry: Entry) => (wordsOf(entry[0]).includes(key) ? 1 : 0)
      const bestOf = (some: ReadonlyArray<Entry>, most: number) =>
        some.length <= most
          ? some
          : some
              .map((entry) => ({ entry, order: (isShort ? isWhole(entry) * 10 : 0) + entry[4] }))
              .sort((a, b) => b.order - a.order)
              .slice(0, most)
              .map(({ entry }) => entry)
      if (!isShort && all.length > VERY_MANY) {
        finish()
        patch.push([key, ...add(bestOf(all, BEST_OF_THREE)), 1])
        const parts = group(all, ([, , latitude, longitude]) =>
          partKey(key, { latitude, longitude }),
        )
        for (const part of [...parts.keys()].sort()) {
          patch.push([part, ...add(bestOf(parts.get(part) ?? [], BEST_OF_PART))])
        }
        continue
      }
      const kept = isShort ? bestOf(all, BEST) : all
      if (piece.size + kept.length > FULL) finish()
      first ??= key
      for (const entry of kept) piece.add(entry)
    }
    finish()
    head[name] = add(patch)
  }

  const finish = () => {
    const beginning = new TextEncoder().encode(JSON.stringify(head).padEnd(HEAD_SIZE))
    if (beginning.length > HEAD_SIZE) throw new Error("The head of the file got too long")
    return Buffer.concat([beginning, ...parts])
  }
  return { addPatch, finish }
}

/** All places of one file, and the towns in it. */
export const pack = (rows: ReadonlyArray<PlaceRow>) => {
  const places = rows.map(
    ([name, kind, sure, street, city, ...rest]): PlaceRow => [
      tidyName(name),
      kind,
      sure,
      tidyStreet(street),
      tidyCity(city),
      ...rest,
    ],
  )
  const { addPatch, finish } = writer()
  for (const [patch, inside] of group(places, (row) => patchOf(spotOf(row)).patch)) {
    addPatch(patch, entriesOf(inside))
  }
  const towns = [...group(places, ([, , , , city, country]) => city && `${city}\n${country}`)]
    .filter(([, inside]) => inside.length >= TOWN_PLACES)
    .map(([key, inside]): Entry => {
      const [city, country] = key.split("\n") as [string, string]
      // The bigger one comes first.
      return [city, country, ...middleOf(inside), inside.length, 0]
    })
  return { bytes: finish(), towns }
}

/** The file that has only towns. One that two files share is where more of it is. */
export const packTowns = (towns: ReadonlyArray<Entry>, patch: string) => {
  const { addPatch, finish } = writer()
  const once = [...group(towns, ([name, country]) => `${wordsOf(name).join(" ")}\n${country}`)]
  addPatch(
    patch,
    once.map(([, same]) => same.reduce((a, b) => (b[4] > a[4] ? b : a))),
  )
  return finish()
}
