import { Effect, Schema } from "effect"
import { HttpServerRequest, HttpServerResponse } from "effect/http"
import { Purse } from "./Purse.ts"
import { Store } from "./Store.ts"

/** Where Apple tells about purchases and refunds. It is entered in App Store Connect. */
export const APPLE_NEWS_PATH = "/stores/apple"

const Body = Schema.Struct({ signedPayload: Schema.String })

/** Apple sends it again for three days, until the answer is that we have it. */
export const appleNews = Effect.gen(function* () {
  const store = yield* Store
  if (store.appStore === null) return HttpServerResponse.empty({ status: 404 })
  const { signedPayload } = yield* HttpServerRequest.schemaBodyJson(Body)
  const news = yield* store.appStore.readNews(signedPayload)
  if (news !== null) yield* (yield* Purse).hear(news)
  return HttpServerResponse.empty({ status: 200 })
}).pipe(
  Effect.catchTag(["NotFromStore", "SchemaError", "HttpServerError"], () =>
    Effect.succeed(HttpServerResponse.empty({ status: 400 })),
  ),
  Effect.withSpan("appleNews"),
)
