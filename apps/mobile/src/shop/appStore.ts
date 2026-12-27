import type { Pack } from "@tact/api"
import { type NativeModule, requireOptionalNativeModule } from "expo"

/** Something that was paid for. Apple keeps it until it is finished. */
export interface StorePurchase {
  readonly id: string
  /** Apple's own record, for the server. */
  readonly signed: string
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

/** Our own small native part, in modules/store. Only iPhones have it. */
export const appStore = requireOptionalNativeModule<TactStoreModule>("TactStore")
