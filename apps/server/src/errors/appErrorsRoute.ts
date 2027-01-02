import { AppError, MOST_APP_ERRORS, MOST_APP_ERRORS_BYTES } from "@tact/api"
import { Effect, Option, Schema } from "effect"
import { HttpServerRequest, HttpServerResponse } from "effect/http"
import { AppErrors } from "./AppErrors.ts"

const Sent = Schema.Array(Schema.Unknown).check(Schema.isMaxLength(MOST_APP_ERRORS))
const decode = Schema.decodeUnknownOption(AppError)

/**
 * Takes errors from an app. It doesn't ask who sends them, and keeps nothing of the request but
 * what fits `AppError` exactly.
 */
export const appErrorsRoute = Effect.gen(function* () {
  const { headers } = yield* HttpServerRequest.HttpServerRequest
  // Also without a length, because then nobody knows how much is coming.
  if (!(Number(headers["content-length"] ?? Number.NaN) <= MOST_APP_ERRORS_BYTES)) {
    return HttpServerResponse.empty({ status: 413 })
  }
  const sent = yield* HttpServerRequest.schemaBodyJson(Sent)
  yield* (yield* AppErrors).add(sent.flatMap((each) => Option.toArray(decode(each))))
  return HttpServerResponse.empty({ status: 204 })
}).pipe(
  Effect.catchTag(["SchemaError", "HttpServerError"], () =>
    Effect.succeed(HttpServerResponse.empty({ status: 400 })),
  ),
  Effect.withSpan("appErrors"),
)
