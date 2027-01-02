import type { Diamonds } from "@tact/api"

/** Where diamonds are bought on this phone. Null means nowhere, so nothing in the app offers it. */
export const whereToBuy = (
  { shop, playStore }: Pick<Diamonds, "shop" | "playStore">,
  os: string,
  hasStore: boolean,
): "standIn" | "store" | null => {
  if (shop === "standIn") return "standIn"
  const isSold = os === "android" ? playStore : shop === "appStore"
  return isSold && hasStore ? "store" : null
}
