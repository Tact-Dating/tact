import { assert, describe, it } from "@effect/vitest"
import { MessageId, type NoteRefused, type Pack, type Purchase } from "@tact/api"
import { Effect, Layer, Ref } from "effect"
import { TestClock } from "effect/testing"
import { Store } from "../src/diamonds/Store.ts"
import { startFeed } from "./startFeed.ts"

const purchase = (pack: Pack): Purchase => ({ _tag: "StandIn", id: crypto.randomUUID(), pack })
const note = () => ({ id: MessageId.make(crypto.randomUUID()), text: "which class is it?" })
const reasonOf = <A>(effect: Effect.Effect<A, NoteRefused>) =>
  Effect.map(Effect.flip(effect), ({ reason }) => reason)

/** Marek with seven diamonds, and Ania in his feed. */
const start = Effect.gen(function* () {
  const all = yield* startFeed
  const { join, marek, purse, seenIn } = all
  const ania = yield* join("woman", ["man"])
  yield* seenIn(marek.id)
  yield* purse.buy(marek.id, purchase("diamonds7"))
  const balance = Effect.map(purse.look(marek.id), ({ balance }) => balance)
  return { ...all, ania, balance }
})

describe("diamonds", () => {
  it.effect("start at none, and a purchase counts once and only for its buyer", () =>
    Effect.gen(function* () {
      const { accounts, count, join, marek, purse } = yield* startFeed
      const ania = yield* join("woman", ["man"])
      assert.deepStrictEqual(yield* purse.look(marek.id), {
        balance: 0,
        shop: "standIn",
        playStore: false,
      })
      const bought = purchase("diamonds15")
      yield* purse.buy(marek.id, bought)
      assert.strictEqual((yield* purse.buy(marek.id, bought)).balance, 15)
      assert.strictEqual((yield* purse.buy(ania.id, bought)).balance, 0)
      assert.strictEqual((yield* purse.buy(marek.id, purchase("diamonds7"))).balance, 22)
      yield* accounts.deleteAccount(marek.id)
      assert.strictEqual(yield* count("diamonds"), 0)
    }),
  )

  it.effect("can't be bought without the stand-in", () =>
    Effect.gen(function* () {
      const store = yield* Store
      assert.strictEqual(store.shop, "closed")
      const { reason } = yield* Effect.flip(store.check(purchase("diamonds7")))
      assert.strictEqual(reason, "unavailable")
    }).pipe(Effect.provide(Layer.fresh(Store.none))),
  )
})

describe("a note", () => {
  it.effect("costs one diamond, opens a chat, and takes both out of each other's feed", () =>
    Effect.gen(function* () {
      const { ania, balance, likes, marek, opened, seenIn } = yield* start
      const hello = note()
      const chatId = yield* likes.sendNote(marek, ania.id, hello)
      // The answer got lost, so the phone asks again.
      assert.strictEqual(yield* likes.sendNote(marek, ania.id, hello), chatId)
      assert.strictEqual(yield* balance, 6)
      assert.deepStrictEqual(
        [...opened.values()],
        [
          {
            id: chatId,
            people: [marek, { id: ania.id, name: "Ania" }],
            note: { ...hello, from: marek.id },
          },
        ],
      )
      assert.deepStrictEqual(yield* seenIn(marek.id), [])
      assert.deepStrictEqual(yield* seenIn(ania.id), [])
      assert.strictEqual(yield* reasonOf(likes.sendNote(marek, ania.id, note())), "notPossible")
      assert.strictEqual(yield* balance, 6)
    }),
  )

  it.effect("is not sent without a diamond, or to someone who can't be reached", () =>
    Effect.gen(function* () {
      const { accounts, ania, balance, feeds, join, likes, marek, opened, seenIn } = yield* start
      yield* seenIn(ania.id)
      assert.strictEqual(yield* reasonOf(likes.sendNote(ania, marek.id, note())), "noDiamonds")
      const refusal = Effect.suspend(() => reasonOf(likes.sendNote(marek, ania.id, note())))

      const notInFeed = yield* join("woman", ["man"])
      assert.strictEqual(
        yield* reasonOf(likes.sendNote(marek, notInFeed.id, note())),
        "notPossible",
      )
      yield* feeds.setSeenBy(ania.id, "nobody")
      assert.strictEqual(yield* refusal, "notPossible")
      yield* feeds.setSeenBy(ania.id, "everyone")
      yield* feeds.setSeenBy(marek.id, "nobody")
      assert.strictEqual(yield* refusal, "hidden")
      yield* feeds.setSeenBy(marek.id, "everyone")
      yield* accounts.withdrawConsent(yield* accounts.look(ania.id))
      assert.strictEqual(yield* refusal, "notPossible")
      assert.strictEqual(yield* balance, 7)
      assert.strictEqual(opened.size, 0)
    }),
  )

  it.effect("the last diamond is spent only once, also by many notes at the same time", () =>
    Effect.gen(function* () {
      const { balance, likes, marek, purse, seenIn, women, opened } = yield* start
      for (const n of [1, 2, 3, 4, 5, 6]) assert.isTrue(yield* purse.pay(marek.id, `before ${n}`))
      yield* women(3)
      const people = yield* seenIn(marek.id)
      const { id, text } = note()
      const sent = yield* Effect.all(
        // The same made-up id for everyone doesn't make it cheaper.
        people.map((person) => Effect.exit(likes.sendNote(marek, person, { id, text }))),
        { concurrency: "unbounded" },
      )
      assert.lengthOf(
        sent.filter((exit) => exit._tag === "Success"),
        1,
      )
      assert.strictEqual(opened.size, 1)
      assert.strictEqual(yield* balance, 0)
    }),
  )

  it.effect("two people who write to each other at once get one chat, and one of them pays", () =>
    Effect.gen(function* () {
      const { ania, balance, likes, marek, opened, purse, seenIn } = yield* start
      yield* seenIn(ania.id)
      yield* purse.buy(ania.id, purchase("diamonds7"))
      yield* Effect.all(
        [
          Effect.exit(likes.sendNote(marek, ania.id, note())),
          Effect.exit(likes.sendNote(ania, marek.id, note())),
        ],
        { concurrency: "unbounded" },
      )
      assert.strictEqual(opened.size, 1)
      assert.strictEqual((yield* balance) + (yield* purse.look(ania.id)).balance, 13)
    }),
  )

  it.effect("that could not be sent can be sent again, and is paid back if it never is", () =>
    Effect.gen(function* () {
      const { ania, balance, chatsDown, likes, marek, opened, purse, seenIn } = yield* start
      yield* seenIn(ania.id)
      const hello = note()
      yield* Ref.set(chatsDown, true)
      yield* Effect.exit(likes.sendNote(marek, ania.id, hello))
      yield* purse.cleanUp
      assert.strictEqual(yield* balance, 6)
      yield* Ref.set(chatsDown, false)
      // Two hearts must not open the chat without the words that were paid for.
      yield* likes.like(ania, marek.id)
      assert.isNull(yield* likes.like(marek, ania.id))
      yield* likes.sendNote(marek, ania.id, hello)
      assert.strictEqual(yield* balance, 6)
      assert.strictEqual(opened.size, 1)
      yield* TestClock.adjust("2 hours")
      yield* purse.cleanUp
      assert.strictEqual(yield* balance, 6)
    }),
  )

  it.effect("gives the diamond and the person back when it never went out", () =>
    Effect.gen(function* () {
      const { ania, balance, chatsDown, likes, marek, purse, seenIn } = yield* start
      yield* Ref.set(chatsDown, true)
      yield* Effect.exit(likes.sendNote(marek, ania.id, note()))
      assert.deepStrictEqual(yield* seenIn(marek.id), [])
      yield* TestClock.adjust("1 hour")
      yield* purse.cleanUp
      assert.strictEqual(yield* balance, 7)
      assert.deepStrictEqual(yield* seenIn(marek.id), [ania.id])
    }),
  )
})
