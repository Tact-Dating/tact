import { type Diamonds, PurchaseRefused } from "@tact/api"
import { Exit } from "effect"
import { expect, it } from "vitest"
import { isOpen } from "../src/shop/isOpen.ts"
import { settle } from "../src/shop/settle.ts"

const purchase = { id: "7", signed: "a.b.c" }

/** What became of the purchase, and what Apple heard was finished. */
const settled = async (answer: Exit.Exit<Diamonds, unknown>, finishes = true) => {
  const finished: Array<string> = []
  const outcome = await settle(
    purchase,
    async ({ signed }) => (signed === purchase.signed ? answer : Exit.fail("another one")),
    async (id) => {
      if (!finishes) throw new Error("Apple is out of reach")
      finished.push(id)
    },
  )
  return { outcome, finished }
}

const given = Exit.succeed<Diamonds>({ balance: 7, shop: "appStore" })

it("finishes a purchase once the server has it", async () => {
  expect(await settled(given)).toEqual({ outcome: "given", finished: ["7"] })
  expect(await settled(given, false)).toEqual({ outcome: "given", finished: [] })
})

it("keeps a purchase that the server didn't take yet", async () => {
  const unavailable = new PurchaseRefused({ reason: "unavailable" })
  for (const error of [{ _tag: "RpcClientError" }, unavailable]) {
    expect(await settled(Exit.fail(error))).toEqual({ outcome: "waits", finished: [] })
  }
})

it("lets go of a purchase that will never count", async () => {
  const refused = Exit.fail(new PurchaseRefused({ reason: "void" }))
  expect(await settled(refused)).toEqual({ outcome: "void", finished: ["7"] })
})

it("offers diamonds only where they can be bought", () => {
  expect(isOpen("closed", true)).toBe(false)
  expect(isOpen("appStore", false)).toBe(false)
  expect(isOpen("appStore", true)).toBe(true)
  expect(isOpen("standIn", false)).toBe(true)
})
