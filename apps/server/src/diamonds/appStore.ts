import { Pack, PurchaseRefused } from "@tact/api"
import { Effect, Schema } from "effect"
import { userIdWith } from "../region.ts"
import { APPLE_ROOT, readSignedByApple } from "./appleSignature.ts"
import { NotFromStore, type StoreNews } from "./Store.ts"

/** Apple's App Store, for the app with this bundle id. Only tests have another `root`. */
export const appStore = (bundleId: string, root = APPLE_ROOT) => {
  const read = <A, I>(schema: Schema.Codec<A, I>, signed: string) =>
    Effect.tryPromise(() => readSignedByApple(signed, root)).pipe(
      Effect.flatMap(Schema.decodeUnknownEffect(schema)),
      Effect.tapError((error) => Effect.logWarning("Not signed by Apple", error)),
      Effect.mapError(() => new NotFromStore()),
    )

  const paidIn = Effect.fnUntraced(function* (signed: string) {
    const bought = yield* read(Transaction, signed)
    const { transactionId, productId, appAccountToken, quantity } = bought
    if (bought.bundleId !== bundleId || quantity !== 1) return yield* new NotFromStore()
    return {
      isRefunded: bought.revocationDate !== undefined,
      // Numbers of trial purchases have nothing to do with those of real ones.
      id: `apple:${bought.environment}:${transactionId}`,
      pack: productId,
      buyer: userIdWith(appAccountToken.toLowerCase()),
    }
  })

  return {
    check: Effect.fnUntraced(function* (signed: string) {
      const { isRefunded, ...paid } = yield* paidIn(signed).pipe(
        // The phone keeps the purchase. If the mistake is ours, it still counts later.
        Effect.catchTag("NotFromStore", () =>
          Effect.fail(new PurchaseRefused({ reason: "unavailable" })),
        ),
      )
      if (isRefunded) return yield* new PurchaseRefused({ reason: "void" })
      return paid
    }),
    /** Reads what Apple sends. Null when it is about something that changes nothing here. */
    readNews: Effect.fnUntraced(function* (signed: string) {
      const { notificationType, data } = yield* read(Notification, signed)
      const kind = KINDS[notificationType]
      if (kind === undefined || data?.signedTransactionInfo === undefined) return null
      const { isRefunded: _, ...paid } = yield* paidIn(data.signedTransactionInfo)
      return { kind, paid }
    }),
  }
}
export type AppStore = ReturnType<typeof appStore>

/** What we read of Apple's record of a purchase. */
const Transaction = Schema.Struct({
  bundleId: Schema.String,
  environment: Schema.Literals(["Production", "Sandbox"]),
  transactionId: Schema.String,
  productId: Pack,
  type: Schema.Literal("Consumable"),
  quantity: Schema.Int,
  /** The app gives it to Apple with every purchase, see `accountToken`. */
  appAccountToken: Schema.String.check(Schema.isUUID()),
  /** Only when the money went back. */
  revocationDate: Schema.optionalKey(Schema.Number),
})

const Notification = Schema.Struct({
  notificationType: Schema.String,
  data: Schema.optionalKey(
    Schema.Struct({ signedTransactionInfo: Schema.optionalKey(Schema.String) }),
  ),
})

const KINDS: Record<string, StoreNews["kind"] | undefined> = {
  ONE_TIME_CHARGE: "paid",
  REFUND: "refunded",
  REVOKE: "refunded",
  REFUND_REVERSED: "refundTakenBack",
}
