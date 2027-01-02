import { type Diamonds, type Pack, type Purchase, PurchaseRefused, type UserId } from "@tact/api"
import { Context, Effect, Layer, Schema } from "effect"
import type { AppStore } from "./appStore.ts"
import type { PlayStore } from "./playStore.ts"

/** What was really paid for. The same purchase always has the same id. */
export interface Paid {
  readonly id: string
  readonly pack: Pack
  /** Who paid, as the store knows it. Null when only the caller can be meant. */
  readonly buyer: UserId | null
  /** Tells the store that the buyer has it, if the server has to. Only after it is so. */
  readonly finish?: Effect.Effect<void>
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
  Pick<Diamonds, "shop" | "playStore"> & {
    readonly check: (purchase: Purchase) => Effect.Effect<Paid, PurchaseRefused>
    /** Null where nothing is sold through Apple, which tells us about refunds by itself. */
    readonly appStore: AppStore | null
    /** Null where nothing is sold through Google, which has to be asked about refunds. */
    readonly google: PlayStore | null
  }
>()("@tact/server/Store") {
  /** Sells through the stores that are given. Without any, nothing can be bought. */
  static readonly selling = ({
    appStore = null,
    google = null,
  }: {
    readonly appStore?: AppStore | null
    readonly google?: PlayStore | null
  }) =>
    Store.of({
      shop: appStore === null ? "closed" : "appStore",
      playStore: google !== null,
      appStore,
      google,
      check: (purchase) => {
        if (purchase._tag === "AppStore" && appStore !== null) {
          return appStore.check(purchase.signed)
        }
        if (purchase._tag === "PlayStore" && google !== null) return google.check(purchase.token)
        return Effect.fail(new PurchaseRefused({ reason: "unavailable" }))
      },
    })

  /** What a server does without a setting. */
  static readonly none = Layer.succeed(Store, Store.selling({}))

  /** Gives diamonds to everyone who asks, so it must stay off where real people are. */
  static readonly standIn = Layer.succeed(Store, {
    ...Store.selling({}),
    shop: "standIn",
    check: (purchase) =>
      purchase._tag === "StandIn"
        ? Effect.succeed({ id: `stand-in:${purchase.id}`, pack: purchase.pack, buyer: null })
        : Effect.fail(new PurchaseRefused({ reason: "unavailable" })),
  })
}
