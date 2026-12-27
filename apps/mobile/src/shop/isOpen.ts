import type { Diamonds } from "@tact/api"

/** Whether diamonds can be bought on this phone. Where they can't, nothing in the app offers it. */
export const isOpen = (shop: Diamonds["shop"], hasAppStore: boolean) =>
  shop === "standIn" || (shop === "appStore" && hasAppStore)
