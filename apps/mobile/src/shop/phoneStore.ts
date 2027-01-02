import type { Pack } from "@tact/api"
import { type NativeModule, requireOptionalNativeModule } from "expo"

/** Something that was paid for. The store keeps it until it is finished. */
export interface StorePurchase {
  /** On Android this is what Google calls the purchase, and all that the server needs. */
  readonly id: string
  /** Apple's own record, for the server. Only iPhones have it. */
  readonly signed?: string
}

declare class TactStoreModule extends NativeModule<{
  onPurchase: (purchase: StorePurchase) => void
}> {
  prices(ids: ReadonlyArray<Pack>): Promise<ReadonlyArray<{ id: Pack; price: string }>>
  buy(
    id: Pack,
    account: string,
  ): Promise<
    | { readonly state: "bought"; readonly purchase: StorePurchase }
    /** Someone, like the bank, still has to say yes. */
    | { readonly state: "pending" }
    | { readonly state: "cancelled" }
  >
  unfinished(): Promise<ReadonlyArray<StorePurchase>>
  finish(id: string): Promise<void>
}

/** The App Store or Google Play. Our own small native part, in modules/store. */
export const phoneStore = requireOptionalNativeModule<TactStoreModule>("TactStore")
