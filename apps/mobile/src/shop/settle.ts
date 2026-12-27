import { type Diamonds, PurchaseRefused } from "@tact/api"
import { Cause, type Exit } from "effect"
import type { StorePurchase } from "./appStore.ts"

/**
 * Gives a purchase to the server. Apple only hears that it is finished once the server has it or
 * said that it never counts. Otherwise it waits, and the app tries again later.
 */
export const settle = async (
  { id, signed }: StorePurchase,
  send: (purchase: {
    readonly _tag: "AppStore"
    readonly signed: string
  }) => Promise<Exit.Exit<Diamonds, unknown>>,
  finish: (id: string) => Promise<void>,
): Promise<"given" | "void" | "waits"> => {
  const exit = await send({ _tag: "AppStore", signed })
  if (exit._tag === "Failure") {
    const error = Cause.squash(exit.cause)
    if (!(error instanceof PurchaseRefused && error.reason === "void")) return "waits"
  }
  // The server counts it once, so it may well come again if this fails.
  await finish(id).catch(console.warn)
  return exit._tag === "Success" ? "given" : "void"
}
