import { type Diamonds, type Purchase, PurchaseRefused } from "@tact/api"
import { Cause, type Exit } from "effect"
import type { StorePurchase } from "./phoneStore.ts"

/**
 * Gives a purchase to the server. The store only hears that it is finished once the server has it.
 * Otherwise it waits, and the app tries again later. Apple also hears it when a purchase never
 * counts. Google doesn't, because then it gives the money back after three days.
 */
export const settle = async (
  { id, signed }: StorePurchase,
  send: (purchase: Purchase) => Promise<Exit.Exit<Diamonds, unknown>>,
  finish: (id: string) => Promise<void>,
): Promise<"given" | "void" | "waits"> => {
  const exit = await send(
    signed === undefined ? { _tag: "PlayStore", token: id } : { _tag: "AppStore", signed },
  )
  if (exit._tag === "Failure") {
    const error = Cause.squash(exit.cause)
    if (!(error instanceof PurchaseRefused && error.reason === "void")) return "waits"
    if (signed === undefined) return "void"
  }
  // The server counts it once, so it may well come again if this fails.
  await finish(id).catch(console.warn)
  return exit._tag === "Success" ? "given" : "void"
}
