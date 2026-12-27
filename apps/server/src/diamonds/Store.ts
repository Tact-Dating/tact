import { type Diamonds, Pack, type Purchase, PurchaseRefused, type UserId } from "@tact/api"
import { Context, Effect, Layer, Schema } from "effect"
import { userIdWith } from "../region.ts"
import { APPLE_ROOT, readSignedByApple } from "./appleSignature.ts"

/** What was really paid for. The same purchase always has the same id. */
export interface Paid {
  readonly id: string
  readonly pack: Pack
  /** Who paid, as the store knows it. Null when only the caller can be meant. */
  readonly buyer: UserId | null
}

/** What a store tells us by itself. */
export interface StoreNews {
  readonly kind: "paid" | "refunded" | "refundTakenBack"
  readonly paid: Paid & { readonly buyer: UserId }
}

export class NotFromStore extends Schema.TaggedError<NotFromStore>()("NotFromStore", {}) {}

/** Finds out whether a purchase is real. */
export class Store extends Context.Service<
  Store,
  {
    readonly shop: Diamonds["shop"]
    readonly check: (purchase: Purchase) => Effect.Effect<Paid, PurchaseRefused>
    /** Reads what Apple sends. Null when it is about something that changes nothing here. */
    readonly readNews: (signed: string) => Effect.Effect<StoreNews | null, NotFromStore>
  }
>()("@tact/server/Store") {
  /** Nothing can be bought. What a server does without a setting. */
  static readonly none = Layer.succeed(Store, {
    shop: "closed",
    check: () => Effect.fail(new PurchaseRefused({ reason: "unavailable" })),
    readNews: () => Effect.fail(new NotFromStore()),
  })

  /** Gives diamonds to everyone who asks, so it must stay off where real people are. */
  static readonly standIn = Layer.succeed(Store, {
    shop: "standIn",
    check: (purchase) =>
      purchase._tag === "StandIn"
        ? Effect.succeed({ id: `stand-in:${purchase.id}`, pack: purchase.pack, buyer: null })
        : Effect.fail(new PurchaseRefused({ reason: "unavailable" })),
    readNews: () => Effect.fail(new NotFromStore()),
  })

  /** Apple's App Store, for the app with this bundle id. Only tests have another `root`. */
  static readonly appStore = (bundleId: string, root = APPLE_ROOT) => {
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

    return Layer.succeed(Store, {
      shop: "appStore",
      check: Effect.fnUntraced(function* (purchase) {
        if (purchase._tag !== "AppStore") {
          return yield* new PurchaseRefused({ reason: "unavailable" })
        }
        const { isRefunded, ...paid } = yield* paidIn(purchase.signed).pipe(
          // The phone keeps the purchase. If the mistake is ours, it still counts later.
          Effect.catchTag("NotFromStore", () =>
            Effect.fail(new PurchaseRefused({ reason: "unavailable" })),
          ),
        )
        if (isRefunded) return yield* new PurchaseRefused({ reason: "void" })
        return paid
      }),
      readNews: Effect.fnUntraced(function* (signed) {
        const { notificationType, data } = yield* read(Notification, signed)
        const kind = KINDS[notificationType]
        if (kind === undefined || data?.signedTransactionInfo === undefined) return null
        const { isRefunded: _, ...paid } = yield* paidIn(data.signedTransactionInfo)
        return { kind, paid }
      }),
    })
  }
}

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
