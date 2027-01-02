import { useCallback, useEffect } from "react"
import { notice } from "../errors/notice.ts"
import { useKept, useOnBack } from "../offline/useReach.ts"
import { useOnReturn } from "../useOnReturn.ts"
import { phoneStore } from "./phoneStore.ts"
import { pricesAtom, useSettle } from "./useDiamonds.ts"

/**
 * Brings purchases to an end that something interrupted: the app was closed, there was no
 * internet, or the bank took its time. It looks when the app opens, when someone comes back to
 * it, and when it gets through to the server again.
 */
export function KeepPurchases() {
  const settle = useSettle()
  useKept(pricesAtom)
  const look = useCallback(() => {
    void (async () => {
      for (const purchase of (await phoneStore?.unfinished()) ?? []) await settle(purchase)
    })().catch((error) => notice("A purchase was not settled", error))
  }, [settle])
  useEffect(look, [look])
  useOnReturn(look)
  useOnBack(look)
  useEffect(() => {
    const listener = phoneStore?.addListener("onPurchase", (purchase) => {
      void settle(purchase).catch((error) => notice("A purchase was not settled", error))
    })
    return () => listener?.remove()
  }, [settle])
  return null
}
