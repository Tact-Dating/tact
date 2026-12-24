import { type Diamonds, type Pack, type Purchase, PurchaseRefused } from "@tact/api"
import { Context, Effect, Layer } from "effect"

/** What was really paid for. The same purchase always has the same id. */
export interface Paid {
  readonly id: string
  readonly pack: Pack
}

/** Asks the stores whether a purchase is real. */
export class Store extends Context.Service<
  Store,
  {
    readonly shop: Diamonds["shop"]
    readonly check: (purchase: Purchase) => Effect.Effect<Paid, PurchaseRefused>
  }
>()("@tact/server/Store") {
  /** Nothing can be bought. What a server does without a setting. */
  static readonly none = Layer.succeed(Store, {
    shop: "closed",
    check: () => Effect.fail(new PurchaseRefused({ reason: "unavailable" })),
  })

  /** Gives diamonds to everyone who asks, so it must stay off where real people are. */
  static readonly standIn = Layer.succeed(Store, {
    shop: "standIn",
    check: ({ id, pack }) => Effect.succeed({ id: `stand-in:${id}`, pack }),
  })
}
