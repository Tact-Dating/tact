import { assert, it } from "@effect/vitest"
import { type PlaceSearch, squareOf, UserId } from "@tact/api"
import { Effect, Layer, Redacted } from "effect"
import { HttpClient, HttpClientResponse } from "effect/http"
import { PlaceService, Places } from "../src/places/Places.ts"

const ania = UserId.make("eu_user_a0000000-0000-4000-8000-000000000001")
const search: PlaceSearch = {
  text: "café",
  near: squareOf(52.2297, 21.0122),
  language: "pl",
}

/** Geoapify, as far as we need it. */
const start = (answer: () => unknown, wait = 0) => {
  const asked: Array<string> = []
  const http = HttpClient.make((request, url) =>
    Effect.sync(() => {
      asked.push(url.href)
      const found = answer()
      return HttpClientResponse.fromWeb(
        request,
        found === null ? new Response("no", { status: 401 }) : Response.json(found),
      )
    }),
  )
  const layer = Places.layer(() => Effect.succeed(wait)).pipe(
    Layer.provide(PlaceService.geoapify(Redacted.make("the-key"))),
    Layer.provide(Layer.succeed(HttpClient.HttpClient, http)),
  )
  const run = <A>(work: (places: Places["Service"]) => Effect.Effect<A>) =>
    Effect.flatMap(Places, work).pipe(Effect.provide(layer)) as Effect.Effect<A>
  return { asked, run }
}

it.effect("finds places near what the map shows, and says only what they are", () =>
  Effect.gen(function* () {
    const { asked, run } = start(() => ({
      results: [
        {
          name: "Café Most",
          address_line1: "Café Most",
          address_line2: "Mostowa 1, Warszawa",
          lat: 52.25,
          lon: 21.02,
        },
        { address_line1: "Praga", lat: 52.26, lon: 21.04 },
      ],
    }))
    assert.deepStrictEqual(yield* run((places) => places.find(ania, search)), [
      {
        name: "Café Most",
        address: "Mostowa 1, Warszawa",
        spot: { latitude: 52.25, longitude: 21.02 },
      },
      { name: "Praga", address: "", spot: { latitude: 52.26, longitude: 21.04 } },
    ])
    const { searchParams } = new URL(asked[0] ?? "")
    assert.strictEqual(searchParams.get("text"), "café")
    assert.strictEqual(searchParams.get("lang"), "pl")
    assert.strictEqual(searchParams.get("apiKey"), "the-key")
    assert.match(searchParams.get("bias") ?? "", /^proximity:21\.0\d*,52\.22\d*$/)
    // Whoever asks stays between them and us.
    assert.notInclude(asked[0], ania)
  }),
)

it.effect("knows what stands at the pin, or that nobody does", () =>
  Effect.gen(function* () {
    const spot = { latitude: 52.25, longitude: 21.02 }
    const { asked, run } = start(() => ({
      results: [{ address_line1: "Mostowa 1", lat: 52.25, lon: 21.02 }],
    }))
    assert.strictEqual(yield* run((places) => places.nameAt(ania, spot, "de")), "Mostowa 1")
    assert.match(asked[0] ?? "", /^https:\/\/api-eu\.geoapify\.com\/v1\/geocode\/reverse\?/)
    const nowhere = start(() => ({ results: [] }))
    assert.isNull(yield* nowhere.run((places) => places.nameAt(ania, spot, "de")))
  }),
)

it.effect("finds nothing when it is refused, after too many, and without a key", () =>
  Effect.gen(function* () {
    const refused = start(() => null)
    assert.isNull(yield* refused.run((places) => places.find(ania, search)))
    const tooMany = start(() => ({ results: [] }), 5000)
    assert.isNull(yield* tooMany.run((places) => places.find(ania, search)))
    assert.lengthOf(tooMany.asked, 0)
    const empty = start(() => ({ results: [] }))
    assert.deepStrictEqual(yield* empty.run((places) => places.find(ania, search)), [])
    const off = Places.layer(() => Effect.die("Nobody counts")).pipe(
      Layer.provide(PlaceService.none),
    )
    const answer = Effect.flatMap(Places, (places) => places.find(ania, search)).pipe(
      Effect.provide(off),
    ) as Effect.Effect<unknown>
    assert.isNull(yield* answer)
  }),
)
