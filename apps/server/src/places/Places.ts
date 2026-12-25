import { FoundPlace, type PlaceSearch, spotIn, type UserId } from "@tact/api"
import type { RuntimeContext } from "alchemy/RuntimeContext"
import { Cause, Context, Effect, Layer, Redacted, Schema } from "effect"
import { HttpClient, HttpClientError, HttpClientRequest, HttpClientResponse } from "effect/http"

/** Whoever has the answers. It can cost money, so it can be left out. */
export class PlaceService extends Context.Service<
  PlaceService,
  {
    readonly find: (search: PlaceSearch) => Effect.Effect<ReadonlyArray<FoundPlace>, unknown>
  } | null
>()("@tact/server/PlaceService") {
  static readonly none = Layer.succeed(PlaceService, null)

  /**
   * https://apidocs.geoapify.com/docs/geocoding/address-autocomplete/. Its places come from
   * OpenStreetMap, so they may be kept and shown on any map. Google forbids both for its own.
   * It learns what someone types and what part of the map they look at, but not who asks.
   */
  static readonly geoapify = (key: Redacted.Redacted<string>) =>
    Layer.effect(
      PlaceService,
      Effect.gen(function* () {
        const http = yield* HttpClient.HttpClient
        return PlaceService.of({
          find: ({ text, near, language }) => {
            const { latitude, longitude } = spotIn(near)
            return HttpClientRequest.get(GEOAPIFY).pipe(
              HttpClientRequest.setUrlParams({
                text,
                lang: language,
                bias: `proximity:${longitude},${latitude}`,
                limit: 5,
                format: "json",
                apiKey: Redacted.value(key),
              }),
              http.execute,
              Effect.flatMap(HttpClientResponse.filterStatusOk),
              Effect.flatMap(HttpClientResponse.schemaBodyJson(Found)),
              Effect.timeout("5 seconds"),
              Effect.map(({ results }) =>
                results.map(({ address_line1, address_line2 = "", lat, lon }) => ({
                  name: address_line1,
                  address: address_line2,
                  spot: { latitude: lat, longitude: lon },
                })),
              ),
            )
          },
        })
      }),
    )
}

const GEOAPIFY = "https://api.geoapify.com/v1/geocode/autocomplete"

const Found = Schema.Struct({
  results: Schema.Array(
    Schema.Struct({
      /** The name, or the street when it has none. */
      address_line1: Schema.String,
      address_line2: Schema.optionalKey(Schema.String),
      lat: FoundPlace.fields.spot.fields.latitude,
      lon: FoundPlace.fields.spot.fields.longitude,
    }),
  ),
})

/** The whole error holds the address, and in it the key and what someone looked for. */
const inShort = (cause: Cause.Cause<unknown>) => {
  const error = Cause.squash(cause)
  if (HttpClientError.isHttpClientError(error)) return error.response?.status ?? "no answer"
  return Cause.isTimeoutError(error) ? "too slow" : "not what we expected"
}

/** Finds places for the map on Android phones. */
export class Places extends Context.Service<
  Places,
  {
    /** Null when it is switched off, doesn't work or was asked too often. The phone goes on alone. */
    readonly find: (
      who: UserId,
      search: PlaceSearch,
    ) => Effect.Effect<ReadonlyArray<FoundPlace> | null>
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
        const find = Effect.fnUntraced(
          function* (who: UserId, search: PlaceSearch) {
            if (service === null) return null
            const wait = yield* count(who).pipe(Effect.provideContext(runtime))
            return wait > 0 ? null : yield* service.find(search)
          },
          Effect.catchCause((cause) =>
            Effect.as(Effect.logError("The search for places failed", inShort(cause)), null),
          ),
        )
        return Places.of({ find })
      }),
    )
}
