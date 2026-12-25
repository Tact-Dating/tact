import { type FoundPlace, type PlaceSearch, Spot, spotIn, type UserId } from "@tact/api"
import type { RuntimeContext } from "alchemy/RuntimeContext"
import { Context, Effect, Layer, Redacted, Schema } from "effect"
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http"

/** Whoever has the answers. It costs money, so it can be left out. */
export class PlaceService extends Context.Service<
  PlaceService,
  {
    readonly find: (search: PlaceSearch) => Effect.Effect<ReadonlyArray<FoundPlace>, unknown>
    readonly open: (id: string, search: string) => Effect.Effect<Spot, unknown>
  } | null
>()("@tact/server/PlaceService") {
  static readonly none = Layer.succeed(PlaceService, null)

  /**
   * https://developers.google.com/maps/documentation/places/web-service/place-autocomplete.
   * It learns what someone types and what part of the map they look at, but not who asks.
   * Asking for more fields than these makes each answer cost more.
   */
  static readonly google = (key: Redacted.Redacted<string>) =>
    Layer.effect(
      PlaceService,
      Effect.gen(function* () {
        const http = yield* HttpClient.HttpClient
        const ask = <A>(
          request: HttpClientRequest.HttpClientRequest,
          fields: string,
          schema: Schema.Codec<A, unknown>,
        ) =>
          request.pipe(
            HttpClientRequest.setHeaders({ "X-Goog-FieldMask": fields }),
            HttpClientRequest.setHeader("X-Goog-Api-Key", Redacted.value(key)),
            http.execute,
            Effect.flatMap(HttpClientResponse.filterStatusOk),
            Effect.flatMap(HttpClientResponse.schemaBodyJson(schema)),
            Effect.timeout("5 seconds"),
          )
        return PlaceService.of({
          find: ({ text, near, language, search }) =>
            HttpClientRequest.post(`${GOOGLE}/places:autocomplete`).pipe(
              HttpClientRequest.bodyJsonUnsafe({
                input: text,
                languageCode: language,
                sessionToken: search,
                locationBias: { circle: { center: spotIn(near), radius: AROUND } },
              }),
              (request) => ask(request, FOUND_FIELDS, Found),
              Effect.map(({ suggestions = [] }) =>
                suggestions.flatMap(({ placePrediction: place }) =>
                  place === undefined
                    ? []
                    : [
                        {
                          id: place.placeId,
                          name: place.structuredFormat.mainText.text,
                          address: place.structuredFormat.secondaryText?.text ?? "",
                        },
                      ],
                ),
              ),
            ),
          open: (id, search) =>
            HttpClientRequest.get(`${GOOGLE}/places/${encodeURIComponent(id)}`).pipe(
              HttpClientRequest.setUrlParams({ sessionToken: search }),
              (request) => ask(request, "location", Opened),
              Effect.map(({ location }) => location),
            ),
        })
      }),
    )
}

const GOOGLE = "https://places.googleapis.com/v1"
/** In meters. Places farther away come later, but they do come. */
const AROUND = 20_000
const FOUND_FIELDS = [
  "suggestions.placePrediction.placeId",
  "suggestions.placePrediction.structuredFormat",
].join(",")

const Words = Schema.Struct({ text: Schema.String })
const Found = Schema.Struct({
  // Without any, Google leaves this out.
  suggestions: Schema.optionalKey(
    Schema.Array(
      Schema.Struct({
        placePrediction: Schema.optionalKey(
          Schema.Struct({
            placeId: Schema.String,
            structuredFormat: Schema.Struct({
              mainText: Words,
              secondaryText: Schema.optionalKey(Words),
            }),
          }),
        ),
      }),
    ),
  ),
})
const Opened = Schema.Struct({ location: Spot })

/** Finds places for the map on Android phones. */
export class Places extends Context.Service<
  Places,
  {
    /** Null when it is switched off, doesn't work or was asked too often. The phone goes on alone. */
    readonly find: (
      who: UserId,
      search: PlaceSearch,
    ) => Effect.Effect<ReadonlyArray<FoundPlace> | null>
    readonly open: (who: UserId, id: string, search: string) => Effect.Effect<Spot | null>
  }
>()("@tact/server/Places") {
  static readonly layer = <E>(
    /** Counts one question. Above 0 it was one too many. */
    count: (who: UserId) => Effect.Effect<number, E, RuntimeContext>,
  ) =>
    Layer.effect(
      Places,
      Effect.gen(function* () {
        const service = yield* PlaceService
        const runtime = yield* Effect.context<RuntimeContext>()
        const ask = Effect.fnUntraced(
          function* <A>(who: UserId, work: Effect.Effect<A, unknown>) {
            const wait = yield* count(who).pipe(Effect.provideContext(runtime))
            return wait > 0 ? null : yield* work
          },
          (work) =>
            Effect.catchCause(work, (cause) =>
              // Without what was searched for.
              Effect.as(Effect.logError("The search for places failed", cause), null),
            ),
        )
        return Places.of({
          find: (who, search) =>
            service === null ? Effect.succeed(null) : ask(who, service.find(search)),
          open: (who, id, search) =>
            service === null ? Effect.succeed(null) : ask(who, service.open(id, search)),
        })
      }),
    )
}
