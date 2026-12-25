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
  search: "00000000-0000-4000-8000-000000000001",
}

/** Google, as far as we need it. */
const start = (answer: (path: string) => unknown, wait = 0) => {
  const asked: Array<{ readonly url: string; readonly body: unknown; readonly headers: object }> =
    []
  const http = HttpClient.make((request, url) =>
    Effect.sync(() => {
      const body =
        request.body._tag === "Uint8Array" ? new TextDecoder().decode(request.body.body) : null
      asked.push({ url: url.href, body: body && JSON.parse(body), headers: request.headers })
      const found = answer(url.pathname)
      return HttpClientResponse.fromWeb(
        request,
        found === null ? new Response("no", { status: 403 }) : Response.json(found),
      )
    }),
  )
  const layer = Places.layer(() => Effect.succeed(wait)).pipe(
    Layer.provide(PlaceService.google(Redacted.make("the-key"))),
    Layer.provide(Layer.succeed(HttpClient.HttpClient, http)),
  )
  const run = <A>(work: (places: Places["Service"]) => Effect.Effect<A>) =>
    Effect.flatMap(Places, work).pipe(Effect.provide(layer)) as Effect.Effect<A>
  return { asked, run }
}

it.effect("finds places near what the map shows, and says only what they are", () =>
  Effect.gen(function* () {
    const { asked, run } = start(() => ({
      suggestions: [
        {
          placePrediction: {
            placeId: "abc-1_",
            structuredFormat: {
              mainText: { text: "Café Most", matches: [] },
              secondaryText: { text: "Warszawa" },
            },
          },
        },
        { queryPrediction: {} },
        { placePrediction: { placeId: "b", structuredFormat: { mainText: { text: "Praga" } } } },
      ],
    }))
    assert.deepStrictEqual(yield* run((places) => places.find(ania, search)), [
      { id: "abc-1_", name: "Café Most", address: "Warszawa" },
      { id: "b", name: "Praga", address: "" },
    ])
    const [question] = asked
    assert.nestedPropertyVal(question, "body.sessionToken", search.search)
    assert.nestedPropertyVal(question, "body.locationBias.circle.center.latitude", 52.225)
    assert.nestedPropertyVal(question, "headers.x-goog-api-key", "the-key")
    // Whoever asks stays between them and us.
    assert.notInclude(JSON.stringify(asked), ania)
  }),
)

it.effect("asks only for the field that costs least when it opens one", () =>
  Effect.gen(function* () {
    const location = { latitude: 52.25, longitude: 21.02 }
    const { asked, run } = start(() => ({ location }))
    const opened = yield* run((places) => places.open(ania, "abc", search.search))
    assert.deepStrictEqual(opened, location)
    assert.nestedPropertyVal(asked[0], "headers.x-goog-fieldmask", "location")
    assert.include(asked[0]?.url, `/v1/places/abc?sessionToken=${search.search}`)
  }),
)

it.effect("leaves it to the phone when Google refuses, after too many, and without a key", () =>
  Effect.gen(function* () {
    const refused = start(() => null)
    assert.isNull(yield* refused.run((places) => places.find(ania, search)))
    const tooMany = start(() => ({}), 5000)
    assert.isNull(yield* tooMany.run((places) => places.find(ania, search)))
    assert.lengthOf(tooMany.asked, 0)
    const empty = start(() => ({}))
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
