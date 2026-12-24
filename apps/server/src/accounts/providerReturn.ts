import { returnUrlOf } from "@tact/api"
import { Effect, Option } from "effect"
import { HttpServerRequest, HttpServerResponse, UrlParams } from "effect/http"

/**
 * Google and Apple post the result of a sign-in here, and it goes on to the app.
 * It is not checked here: the app sends it back with its secret nonce.
 */
export const providerReturn = (isAllowed: (returnUrl: string) => boolean) =>
  Effect.gen(function* () {
    const request = yield* HttpServerRequest.HttpServerRequest
    const form = yield* request.urlParamsBody
    const read = (name: string) => Option.getOrUndefined(UrlParams.getFirst(form, name))
    const state = read("state")
    const returnUrl = returnUrlOf(state ?? "")
    if (state === undefined || !isAllowed(returnUrl)) {
      return HttpServerResponse.empty({ status: 400 })
    }
    const idToken = read("id_token")
    const result = new URLSearchParams({
      state,
      ...(idToken === undefined ? { error: read("error") ?? "unknown" } : { id_token: idToken }),
    })
    // After a "#", so it never ends up in a web server's log.
    return HttpServerResponse.redirect(`${returnUrl}#${result}`, {
      status: 303,
      headers: { "cache-control": "no-store", "referrer-policy": "no-referrer" },
    })
  }).pipe(
    Effect.catchTag("HttpServerError", () =>
      Effect.succeed(HttpServerResponse.empty({ status: 400 })),
    ),
  )
