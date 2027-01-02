import { type Diamonds, PurchaseRefused } from "@tact/api"
import { Exit } from "effect"
import { expect, it } from "vitest"
import type { StorePurchase } from "../src/shop/phoneStore.ts"
import { settle } from "../src/shop/settle.ts"
import { whereToBuy } from "../src/shop/whereToBuy.ts"

const apples = { id: "7", signed: "a.b.c" }
const googles = { id: "a.b-c" }

/** What became of the purchase, and what the store heard was finished. */
const settled = async (
  answer: Exit.Exit<Diamonds, unknown>,
  finishes = true,
  purchase: StorePurchase = apples,
) => {
  const finished: Array<string> = []
  const outcome = await settle(
    purchase,
    async (sent) => {
      expect(sent).toEqual(
        purchase === apples
          ? { _tag: "AppStore", signed: "a.b.c" }
          : { _tag: "PlayStore", token: "a.b-c" },
      )
      return answer
    },
    async (id) => {
      if (!finishes) throw new Error("The store is out of reach")
      finished.push(id)
    },
  )
  return { outcome, finished }
}

const given = Exit.succeed<Diamonds>({ balance: 7, shop: "appStore", playStore: true })

it("finishes a purchase once the server has it", async () => {
  expect(await settled(given)).toEqual({ outcome: "given", finished: ["7"] })
  expect(await settled(given, false)).toEqual({ outcome: "given", finished: [] })
  expect(await settled(given, true, googles)).toEqual({ outcome: "given", finished: ["a.b-c"] })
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
  // Google gives the money back for what is never finished.
  expect(await settled(refused, true, googles)).toEqual({ outcome: "void", finished: [] })
})

it("offers diamonds only where they can be bought", () => {
  const closed = { shop: "closed", playStore: false } as const
  const apple = { shop: "appStore", playStore: false } as const
  const google = { shop: "closed", playStore: true } as const
  const standIn = { shop: "standIn", playStore: false } as const
  expect(whereToBuy(closed, "ios", true)).toBe(null)
  expect(whereToBuy(apple, "ios", true)).toBe("store")
  expect(whereToBuy(apple, "ios", false)).toBe(null)
  expect(whereToBuy(apple, "android", true)).toBe(null)
  expect(whereToBuy(google, "android", true)).toBe("store")
  expect(whereToBuy(google, "android", false)).toBe(null)
  expect(whereToBuy(google, "ios", true)).toBe(null)
  expect(whereToBuy(standIn, "web", false)).toBe("standIn")
})
