import type { ReadWriteBucketClient } from "@alchemy.run/cloudflare/R2"
import { assert, it } from "@effect/vitest"
import { type FoundPlace, type PlaceSearch, type Spot, squareOf, UserId } from "@tact/api"
import { Effect, Layer } from "effect"
import { PlaceService, Places } from "../src/places/Places.ts"
import { type PlaceRow, pack, packTowns } from "../src/places/pack.ts"
import { type Entry, patchOf, TOWNS } from "../src/places/placeFile.ts"

const ania = UserId.make("eu_user_a0000000-0000-4000-8000-000000000001")

const place = (
  name: string,
  street: string,
  { latitude, longitude }: Spot,
  { sure = 0.9, city = "Warszawa", country = "PL" } = {},
): PlaceRow => [name, "food_and_drink", sure, street, city, country, latitude, longitude]
const MOST = { latitude: 52.2497, longitude: 21.0222 }
const TOPIEL = { latitude: 52.23907, longitude: 21.02412 }
const north = ({ latitude, longitude }: Spot, meters: number) => ({
  latitude: latitude + meters / 111_200,
  longitude,
})

const KRAKOW = { latitude: 50.06, longitude: 19.94 }
const TOKYO = { latitude: 35.681, longitude: 139.767 }

const PLACES: ReadonlyArray<PlaceRow> = [
  place("Café Most Sp. z o.o.", "ul. Mostowa 1", MOST),
  // The same again.
  place("Cafe Most", "Mostowa 1", north(MOST, 30), { sure: 0.7, city: "Warsaw" }),
  place("Żółw", "", north(MOST, 2_000)),
  // The first letter is Cyrillic.
  place("Moss Сafe", "Mostowa 40", north(MOST, 900)),
  place("4 Pokoje", "Topiel 90", north(TOPIEL, 400)),
  place("Tarta", "19A Topiel", TOPIEL),
  // In the next patch, which begins at 52.5.
  place("Daleko", "", { latitude: 52.51, longitude: 21.02 }),
  place("Mostek", "", KRAKOW, { city: "Kraków" }),
  ...Array.from({ length: 50 }, (_, at) =>
    place(`Pierogi ${at}`, "", north(KRAKOW, 300 * at), { city: "Kraków" }),
  ),
  place("東京駅カフェ", "", TOKYO, { city: "東京", country: "JP" }),
  // More than one piece can hold.
  ...Array.from({ length: 1000 }, (_, at) =>
    place(`Restaurant ${at === 0 ? "Zebra" : `Nr${at}`}`, "", north(TOKYO, 20 * at), {
      sure: at === 0 ? 0.6 : 0.9,
      city: "",
      country: "JP",
    }),
  ),
]

const packed = () => {
  const files = new Map<string, Uint8Array<ArrayBuffer>>()
  const towns: Array<Entry> = []
  const byFile = Map.groupBy(
    PLACES,
    ([, , , , , , latitude, longitude]) => patchOf({ latitude, longitude }).file,
  )
  for (const [file, rows] of byFile) {
    const done = pack(rows)
    files.set(file, new Uint8Array(done.bytes))
    towns.push(...done.towns)
  }
  return files.set(TOWNS.file, new Uint8Array(packTowns(towns, TOWNS.patch)))
}
const FILES = packed()

/** Our files, as far as the search needs them. */
const start = ({ wait = 0, files = FILES } = {}) => {
  const asked: Array<string> = []
  const bucket = {
    get: (key: string, { range }: { range: { offset: number; length: number } }) =>
      Effect.sync(() => {
        asked.push(key)
        const file = files.get(key)
        if (!file) return null
        const part = file.slice(range.offset, range.offset + range.length)
        return { arrayBuffer: () => Effect.succeed(part.buffer) }
      }),
  } as unknown as ReadWriteBucketClient
  const layer = Places.layer(() => Effect.succeed(wait)).pipe(
    Layer.provide(PlaceService.inFiles(bucket)),
  )
  const find = (text: string, near: Spot = MOST) =>
    Effect.flatMap(Places, (places) =>
      places.find(ania, {
        text,
        near: squareOf(near.latitude, near.longitude),
        language: "pl",
      } satisfies PlaceSearch),
    ).pipe(Effect.provide(layer)) as Effect.Effect<ReadonlyArray<FoundPlace> | null>
  const namesFor = (text: string, near?: Spot) =>
    Effect.map(find(text, near), (found) => found?.map(({ name }) => name))
  return { asked, find, namesFor }
}

it.effect("finds places by how their names begin, once each", () =>
  Effect.gen(function* () {
    const { find, namesFor } = start()
    assert.deepStrictEqual(yield* find("cafe mo"), [
      { name: "Café Most", address: "Mostowa 1, Warszawa", spot: MOST },
      { name: "Moss Сafe", address: "Mostowa 40, Warszawa", spot: north(MOST, 900) },
    ])
    assert.deepStrictEqual(yield* namesFor("ZOLW"), ["Żółw"])
    assert.deepStrictEqual(yield* namesFor("4 pokoje"), ["4 Pokoje"])
    assert.include((yield* namesFor("mo")) ?? [], "Café Most")
    // By the street that it is in.
    assert.deepStrictEqual(yield* namesFor("cafe mostowa"), ["Café Most", "Moss Сafe"])
    assert.deepStrictEqual(yield* namesFor("constructor"), [])
    assert.deepStrictEqual(yield* namesFor("?!"), [])
  }),
)

it.effect("finds a street by the places in it, also with a number", () =>
  Effect.gen(function* () {
    const { find } = start()
    for (const text of ["ul. Topiel 19a", "topiel"]) {
      const found = yield* find(text)
      assert.strictEqual(found?.[0]?.name, "Topiel")
      assert.strictEqual(found?.[0]?.address, "Warszawa")
    }
  }),
)

it.effect("works everywhere, for what is close and for towns", () =>
  Effect.gen(function* () {
    const { namesFor } = start()
    // It lies in the next patch.
    assert.deepStrictEqual(yield* namesFor("daleko", north(MOST, 25_000)), ["Daleko"])
    assert.deepStrictEqual(yield* namesFor("mostek"), [])
    assert.deepStrictEqual(yield* namesFor("mostek", KRAKOW), ["Mostek"])
    assert.deepStrictEqual(yield* namesFor("krak"), ["Kraków"])
    // No spaces between the words.
    assert.deepStrictEqual(yield* namesFor("カフェ", TOKYO), ["東京駅カフェ"])
    // Nobody lives there.
    assert.deepStrictEqual(yield* namesFor("cafe", { latitude: 0, longitude: -140 }), [])
  }),
)

it.effect("finds a rare name behind a word that many have", () =>
  Effect.gen(function* () {
    const { namesFor } = start()
    assert.deepStrictEqual(yield* namesFor("restaurant zebra", TOKYO), ["Restaurant Zebra"])
    assert.lengthOf((yield* namesFor("restaurant", TOKYO)) ?? [], 8)
  }),
)

it.effect("remembers where the pieces are, until the files are replaced", () =>
  Effect.gen(function* () {
    const files = new Map(FILES)
    const { asked, namesFor } = start({ files })
    yield* namesFor("zolw")
    const first = asked.length
    yield* namesFor("zolw")
    assert.isBelow(asked.length - first, first)

    const { bytes } = pack([
      place("Aaa", "", MOST),
      ...PLACES.filter(([, , , , city]) => city === "Warszawa"),
    ])
    files.set(patchOf(MOST).file, new Uint8Array(bytes))
    assert.deepStrictEqual(yield* namesFor("zolw"), ["Żółw"])
  }),
)

it.effect("finds nothing for whoever asks too often, and before there are files", () =>
  Effect.gen(function* () {
    const { asked, namesFor } = start({ wait: 5000 })
    assert.isUndefined(yield* namesFor("cafe"))
    assert.lengthOf(asked, 0)
    assert.deepStrictEqual(yield* start({ files: new Map() }).namesFor("cafe"), [])
  }),
)
