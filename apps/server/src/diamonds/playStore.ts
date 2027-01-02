import { Pack, PurchaseRefused } from "@tact/api"
import { Effect, Redacted, Schedule, Schema } from "effect"
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http"
import { SqlClient } from "effect/sql"
import { type GoogleKey, googlePass, makePasses } from "../passes.ts"
import { userIdWith } from "../region.ts"
import type { Paid } from "./Store.ts"

const FOR_PURCHASES = "https://www.googleapis.com/auth/androidpublisher"

/** Purchases have names of their own, so that none of Apple's can be meant. */
const ID = "google:"

/**
 * Google Play, for the app with this package name. Nothing from there comes signed in a way that
 * says enough, so Google is asked about everything, in the name of a service account.
 * https://developers.google.com/android-publisher/api-ref/rest
 */
export const playStore = Effect.fnUntraced(function* (
  app: string,
  secret: Redacted.Redacted<Pick<GoogleKey, "client_email" | "private_key">>,
) {
  const http = yield* HttpClient.HttpClient
  const passes = makePasses(yield* SqlClient.SqlClient)
  const makePass = googlePass(Redacted.value(secret), FOR_PURCHASES, http)
  const purchases = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${encodeURIComponent(app)}/purchases`

  const ask = (request: HttpClientRequest.HttpClientRequest) =>
    Effect.gen(function* () {
      const pass = yield* passes.get("googlePlay", makePass)
      const response = yield* http.execute(HttpClientRequest.bearerToken(request, pass))
      if (response.status === 401) yield* passes.drop("googlePlay")
      return yield* HttpClientResponse.filterStatusOk(response)
    }).pipe(Effect.timeout("10 seconds"))

  const look = (token: string) =>
    ask(HttpClientRequest.get(`${purchases}/productsv2/tokens/${encodeURIComponent(token)}`)).pipe(
      Effect.flatMap(HttpClientResponse.schemaBodyJson(Bought)),
    )

  /**
   * Google gives the money back after three days unless it hears this, and the phone could keep
   * quiet to get both. The phone says it too, so it doesn't matter much if this fails.
   */
  const finish = (pack: Pack, token: string) =>
    ask(
      HttpClientRequest.post(
        `${purchases}/products/${pack}/tokens/${encodeURIComponent(token)}:consume`,
      ),
    ).pipe(
      Effect.retry({ times: 2, schedule: Schedule.exponential("200 millis") }),
      Effect.asVoid,
      Effect.catchCause((cause) => Effect.logError("Google did not hear of a purchase", cause)),
    )

  return {
    check: Effect.fnUntraced(function* (token: string) {
      const bought = yield* look(token).pipe(
        Effect.tapError((error) => Effect.logWarning("Google did not confirm a purchase", error)),
        // The phone keeps the purchase. If the mistake is ours, it still counts later.
        Effect.mapError(() => new PurchaseRefused({ reason: "unavailable" })),
      )
      const state = bought.purchaseStateContext.purchaseState
      if (state === "CANCELLED") return yield* new PurchaseRefused({ reason: "void" })
      const [{ productId, productOfferDetails: details }] = bought.productLineItem
      if (state !== "PURCHASED" || (details?.quantity ?? 1) !== 1) {
        return yield* new PurchaseRefused({ reason: "unavailable" })
      }
      const paid: Paid = {
        id: `${ID}${token}`,
        pack: productId,
        buyer: userIdWith(bought.obfuscatedExternalAccountId.toLowerCase()),
      }
      return details?.consumptionState === "CONSUMPTION_STATE_CONSUMED"
        ? paid
        : { ...paid, finish: finish(productId, token) }
    }),
    /** The ids of purchases whose money went back in the last 30 days, which is all Google says. */
    refunded: Effect.gen(function* () {
      const ids: Array<string> = []
      let page: string | undefined
      do {
        const answer = yield* ask(
          HttpClientRequest.get(`${purchases}/voidedpurchases`).pipe(
            HttpClientRequest.setUrlParams(page === undefined ? {} : { token: page }),
          ),
        ).pipe(Effect.flatMap(HttpClientResponse.schemaBodyJson(Refunded)))
        ids.push(...(answer.voidedPurchases ?? []).map(({ purchaseToken }) => ID + purchaseToken))
        page = answer.tokenPagination?.nextPageToken
      } while (page !== undefined && page !== "")
      return ids
    }),
    /** Who paid. Null when Google doesn't know it any more, or it isn't one of ours. */
    buyerOf: (id: string) =>
      look(id.slice(ID.length)).pipe(
        Effect.map((bought) => userIdWith(bought.obfuscatedExternalAccountId.toLowerCase())),
        Effect.catch((error) =>
          Effect.as(Effect.logWarning("Nobody is known for a refund", error), null),
        ),
      ),
  }
})
export type PlayStore = Effect.Success<ReturnType<typeof playStore>>

/** What we read of Google's record of a purchase. */
const Bought = Schema.Struct({
  purchaseStateContext: Schema.Struct({ purchaseState: Schema.String }),
  /** The app gives it to Google with every purchase, see `accountToken`. */
  obfuscatedExternalAccountId: Schema.String.check(Schema.isUUID()),
  productLineItem: Schema.Tuple([
    Schema.Struct({
      productId: Pack,
      productOfferDetails: Schema.optionalKey(
        Schema.Struct({
          quantity: Schema.optionalKey(Schema.Int),
          consumptionState: Schema.optionalKey(Schema.String),
        }),
      ),
    }),
  ]),
})

const Refunded = Schema.Struct({
  voidedPurchases: Schema.optionalKey(
    Schema.Array(Schema.Struct({ purchaseToken: Schema.String })),
  ),
  tokenPagination: Schema.optionalKey(
    Schema.Struct({ nextPageToken: Schema.optionalKey(Schema.String) }),
  ),
})
