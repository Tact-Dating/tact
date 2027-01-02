import { useAtomSet, useAtomValue } from "@effect/atom-react"
import { type Diamonds, PACKS, Pack } from "@tact/api"
import { Effect } from "effect"
import { AsyncResult, Atom } from "effect/reactivity"
import { useCallback } from "react"
import { Platform } from "react-native"
import { DIAMONDS_KEY, diamondsAtom, TactApi } from "../api.ts"
import { phoneStore, type StorePurchase } from "./phoneStore.ts"
import { settle } from "./settle.ts"
import { whereToBuy } from "./whereToBuy.ts"

/** Where this phone buys them. */
export const placeToBuy = (diamonds: Diamonds) =>
  whereToBuy(diamonds, Platform.OS, phoneStore !== null)

/** What someone has, and whether they can buy more. Until that is known, nothing is offered. */
export const useDiamonds = () => {
  const diamonds = useAtomValue(diamondsAtom)
  const known = AsyncResult.isSuccess(diamonds) ? diamonds.value : null
  const canBuy = known !== null && placeToBuy(known) !== null
  const balance = known?.balance ?? null
  return { balance, canBuy, hasSome: balance !== null && balance > 0 }
}

/** Only for testing. The real ones come from the store, in the person's own currency. */
const TEST_PRICES: Prices = {
  diamonds3: "24.99 zł",
  diamonds7: "49.99 zł",
  diamonds15: "99.99 zł",
}

type Prices = Partial<Record<Pack, string>>

/** What each pack costs. Those that the store doesn't sell here are missing. */
export const pricesAtom = Atom.make((get) =>
  Effect.gen(function* () {
    const place = placeToBuy(yield* get.result(diamondsAtom))
    if (place !== "store" || phoneStore === null) return TEST_PRICES
    const store = phoneStore
    const sold = yield* Effect.tryPromise(() => store.prices(Pack.literals))
    const prices: Prices = Object.fromEntries(
      sold.filter(({ id }) => id in PACKS).map(({ id, price }) => [id, price]),
    )
    return sold.length > 0 ? prices : yield* Effect.fail("The store sells none of them")
  }),
)

/** Gives a purchase from the store to the server. */
export const useSettle = () => {
  const buy = useAtomSet(TactApi.mutation("BuyDiamonds"), { mode: "promiseExit" })
  return useCallback(
    (purchase: StorePurchase) =>
      settle(
        purchase,
        (purchase) => buy({ payload: { purchase }, reactivityKeys: [DIAMONDS_KEY] }),
        async (id) => phoneStore?.finish(id),
      ),
    [buy],
  )
}
