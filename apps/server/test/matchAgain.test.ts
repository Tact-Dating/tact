import { assert, describe, it } from "@effect/vitest"
import {
  type ChatId,
  MessageId,
  type Person,
  type Purchase,
  RESTS_FOR,
  type UserId,
} from "@tact/api"
import { Context, Duration, Effect, Layer } from "effect"
import { SqlClient } from "effect/sql"
import { TestClock } from "effect/testing"
import { ChatDirectory } from "../src/chat/ChatDirectory.ts"
import { startFeed } from "./startFeed.ts"

const purchase = (): Purchase => ({ _tag: "StandIn", id: crypto.randomUUID(), pack: "diamonds5" })
const DAY = Duration.toMillis(Duration.days(1))

/** Marek and Ania, with the list of chats that the server has. */
const start = Effect.gen(function* () {
  const all = yield* startFeed
  const { cleanUp, feeds, likes, marek, now, opened, seenIn, sql } = all
  const directory = Context.get(
    yield* Layer.build(
      ChatDirectory.layer.pipe(Layer.provide(Layer.succeed(SqlClient.SqlClient, sql))),
    ),
    ChatDirectory,
  )
  const ania = yield* all.join("woman", ["man"])
  const listed = Effect.fnUntraced(function* (id: ChatId) {
    const chat = opened.get(id) ?? assert.fail("The chat did not open")
    yield* directory.add(chat, yield* now, (yield* now) + DAY)
    return id
  })
  /** Two hearts, and the chat that they open. */
  const match = Effect.gen(function* () {
    for (const { id } of [marek, ania]) yield* seenIn(id)
    assert.isNull(yield* likes.like(marek, ania.id))
    const chat = yield* likes.like(ania, marek.id)
    return yield* listed(chat?.id ?? assert.fail("No match"))
  })
  const sees = Effect.fnUntraced(function* (me: Person, other: Person) {
    for (const { id } of [marek, ania]) yield* feeds.wasHere(id)
    return (yield* seenIn(me.id)).includes(other.id)
  })
  /** Whether both see each other so long after now, once the clean-up has run. */
  const meetAfter = Effect.fnUntraced(function* (time: Duration.Input) {
    yield* TestClock.adjust(time)
    yield* cleanUp.run
    const both = [yield* sees(marek, ania), yield* sees(ania, marek)]
    assert.strictEqual(both[0], both[1])
    return both[0]
  })
  const takesNotes = (me: UserId) =>
    Effect.map(feeds.open(me), ({ people }) => people[0]?.takesNotes)
  return { ...all, ania, directory, listed, match, meetAfter, takesNotes }
})
const note = () => ({ id: MessageId.make(crypto.randomUUID()), text: "hello?" })

describe("matching again", () => {
  it.effect("a day after the time ran out, by two new hearts and in a new chat", () =>
    Effect.gen(function* () {
      const { ania, count, directory, likes, marek, match, meetAfter, takesNotes } = yield* start
      const first = yield* match
      yield* TestClock.adjust("1 day")
      yield* directory.remove(first)
      assert.strictEqual(yield* count("likes"), 0)
      // Still on the screen from before. It must not count later either.
      assert.isNull(yield* likes.like(marek, ania.id))
      assert.strictEqual(yield* count("likes"), 0)

      assert.isFalse(yield* meetAfter("23 hours"))
      assert.isTrue(yield* meetAfter("1 hour"))
      assert.isTrue(yield* takesNotes(marek.id))
      const second = yield* match
      assert.notStrictEqual(second, first)
      assert.isFalse(yield* meetAfter("1 minute"))
      // As often as they like.
      yield* TestClock.adjust("1 day")
      yield* directory.remove(second)
      assert.isTrue(yield* meetAfter("1 day"))
    }),
  )

  it.effect("a week after a goodbye, whenever it was read, and not with a diamond", () =>
    Effect.gen(function* () {
      const { ania, directory, likes, marek, match, meetAfter, now, purse, takesNotes } =
        yield* start
      yield* purse.buy(marek.id, purchase())
      const chat = yield* match
      yield* directory.leave(chat, ania.id, (yield* now) + DAY)
      yield* TestClock.adjust("20 hours")
      yield* directory.remove(chat)
      assert.isFalse(yield* meetAfter("6 days"))
      assert.isTrue(yield* meetAfter("4 hours"))

      assert.isFalse(yield* takesNotes(marek.id))
      const refused = yield* Effect.flip(likes.sendNote(marek, ania.id, note()))
      assert.strictEqual(refused.reason, "notPossible")
      assert.strictEqual((yield* purse.look(marek.id)).balance, 5)
      // Whoever left may change their mind.
      assert.isTrue(yield* takesNotes(ania.id))
      yield* match
    }),
  )

  it.effect("a note without an answer stays paid, and is the only one", () =>
    Effect.gen(function* () {
      const { ania, directory, likes, listed, marek, meetAfter, purse, seenIn, takesNotes } =
        yield* start
      yield* purse.buy(marek.id, purchase())
      yield* seenIn(marek.id)
      const chat = yield* listed(yield* likes.sendNote(marek, ania.id, note()))
      yield* TestClock.adjust("1 day")
      yield* directory.remove(chat)
      assert.isTrue(yield* meetAfter("1 day"))
      assert.strictEqual((yield* purse.look(marek.id)).balance, 4)
      assert.isFalse(yield* takesNotes(marek.id))
      assert.isTrue(yield* takesNotes(ania.id))
    }),
  )

  it.effect("not while one blocks the other, and not at once after that", () =>
    Effect.gen(function* () {
      const { ania, blocks, directory, marek, match, meetAfter } = yield* start
      const chat = yield* match
      yield* blocks.add(marek.id, ania.id)
      yield* directory.remove(chat)
      yield* blocks.remove(marek.id, ania.id)
      assert.isFalse(yield* meetAfter("6 days"))
      yield* blocks.add(marek.id, ania.id)
      assert.isFalse(yield* meetAfter(Duration.times(RESTS_FOR.left, 2)))
    }),
  )

  it.effect("also for two who met by an invitation", () =>
    Effect.gen(function* () {
      const { ania, count, directory, match, marek, meetAfter, sql } = yield* start
      const chat = yield* match
      yield* sql`
        INSERT INTO invited (user_id, inviter_id, joined_at, answer, answered_at)
        VALUES (${ania.id}, ${marek.id}, 0, 'hello', ${Number.MAX_SAFE_INTEGER})`
      yield* TestClock.adjust("1 day")
      yield* directory.remove(chat)
      assert.strictEqual(yield* count("invited"), 0)
      assert.isTrue(yield* meetAfter("1 day"))
    }),
  )
})
