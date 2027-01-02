import { assert, describe, it } from "@effect/vitest"
import { DateId, MessageId, type UserId } from "@tact/api"
import { Context, Duration, Effect, Layer } from "effect"
import { SqlClient } from "effect/sql"
import { TestClock } from "effect/testing"
import { ChatDirectory } from "../src/chat/ChatDirectory.ts"
import { LateCancels } from "../src/safety/LateCancels.ts"
import { startFeed } from "./startFeed.ts"

const HOUR = Duration.toMillis("1 hour")
const WEEK = Duration.toMillis("7 days")

/** Marek is the one who cancels. */
const start = Effect.gen(function* () {
  const all = yield* startFeed
  const { decisions, marek, now, sql } = all
  const services = yield* Layer.build(
    Layer.merge(ChatDirectory.layer, LateCancels.layer).pipe(
      Layer.provide(Layer.succeed(SqlClient.SqlClient, sql)),
    ),
  )
  const lateCancels = Context.get(services, LateCancels)
  const ania = yield* all.join("woman", ["man"])
  const cancels = Effect.fnUntraced(function* (other: UserId = ania.id, warned = true) {
    const cancelledAt = yield* now
    const date = DateId.make(crypto.randomUUID())
    const cancel = { date, by: marek.id, other, startsAt: cancelledAt + HOUR, cancelledAt, warned }
    // The chat says it again when it did not hear back.
    const begins = yield* lateCancels.note(cancel)
    assert.isFalse(yield* lateCancels.note(cancel))
    return begins
  })
  const directory = Context.get(services, ChatDirectory)
  return {
    ...all,
    ania,
    cancels,
    directory,
    lateCancels,
    counted: Effect.map(all.accounts.look(marek.id), (me) => me.lateCancels),
    noDates: directory.noDatesFor([ania, marek]),
    news: Effect.map(decisions.newsFor(marek.id), (news) => news.decisions),
  }
})

describe("cancelling dates again and again", () => {
  it.effect("means no new dates for a week, from the third one in 14 days on", () =>
    Effect.gen(function* () {
      const all = yield* start
      const { ania, cancels, counted, directory, marek, news, noDates, now } = all
      const first = yield* now
      assert.isFalse(yield* cancels())
      yield* TestClock.adjust("2 days")
      assert.isFalse(yield* cancels())
      assert.strictEqual(yield* counted, 2)
      assert.deepStrictEqual(yield* news, [])
      assert.deepStrictEqual(yield* noDates, [])
      yield* TestClock.adjust("11 days")
      assert.isTrue(yield* cancels())

      const until = (yield* now) + WEEK
      assert.deepStrictEqual(yield* noDates, [{ by: marek.id, until }])
      const [decision] = yield* news
      const second = first + 48 * HOUR
      assert.deepInclude(decision, {
        measure: "noDates",
        rule: "cancelled",
        automatic: true,
        appeal: "possible",
      })
      assert.deepStrictEqual(decision?.cancelled, [
        first + HOUR,
        second + HOUR,
        until - WEEK + HOUR,
      ])
      assert.deepStrictEqual(decision?.pause, { lasts: WEEK, left: WEEK, until })
      // Writing goes on, also to someone new.
      assert.strictEqual(yield* directory.standingOf([ania, marek]), "open")
      assert.isNull((yield* all.accounts.look(marek.id)).quietUntil)
      yield* all.seenIn(marek.id)
      const note = { id: MessageId.make(crypto.randomUUID()), text: "Hi" }
      const refused = yield* Effect.flip(all.likes.sendNote(marek, ania.id, note))
      assert.notStrictEqual(refused.reason, "quiet")

      // They start from zero.
      assert.strictEqual(yield* counted, 0)
      assert.isFalse(yield* cancels())
      yield* TestClock.adjust("7 days")
      assert.deepStrictEqual(yield* noDates, [])
    }).pipe(Effect.scoped),
  )

  it.effect("counts for 14 days, and leads to nothing without a warning", () =>
    Effect.gen(function* () {
      const { cancels, counted, lateCancels, noDates, sql } = yield* start
      yield* cancels()
      yield* cancels()
      yield* TestClock.adjust("14 days")
      assert.strictEqual(yield* counted, 0)
      assert.isFalse(yield* cancels())
      yield* lateCancels.cleanUp
      assert.lengthOf(yield* sql`SELECT 1 FROM late_cancels`, 1)
      assert.isFalse(yield* cancels())
      assert.isFalse(yield* cancels(undefined, false))
      assert.deepStrictEqual(yield* noDates, [])
      assert.isTrue(yield* cancels())
    }).pipe(Effect.scoped),
  )

  it.effect("forgets which dates counted 6 months after it was read, but not the decision", () =>
    Effect.gen(function* () {
      const { cancels, decisions, lateCancels, marek, news, sql } = yield* start
      for (let times = 0; times < 3; times++) yield* cancels()
      const id = (yield* news)[0]?.id
      if (id === undefined) return assert.fail("There is no decision")
      const kept = sql`SELECT cancelled IS NOT NULL AS dates FROM decisions`
      yield* TestClock.adjust("10 days")
      yield* decisions.markRead(marek.id, [id], [])
      yield* TestClock.adjust("182 days")
      yield* lateCancels.cleanUp
      assert.deepStrictEqual(yield* kept, [{ dates: 1 }])
      yield* TestClock.adjust("1 day")
      yield* lateCancels.cleanUp
      assert.deepStrictEqual(yield* kept, [{ dates: 0 }])
    }).pipe(Effect.scoped),
  )

  it.effect("waits while a moderator looks at it again", () =>
    Effect.gen(function* () {
      const all = yield* start
      const { cancels, decisions, marek, moderation, news, noDates, now } = all
      for (let times = 0; times < 3; times++) yield* cancels()
      const id = (yield* news)[0]?.id
      if (id === undefined) return assert.fail("There is no decision")
      assert.isFalse((yield* decisions.markRead(marek.id, [id], [])).pauseChanged)
      yield* TestClock.adjust("2 days")
      assert.isTrue((yield* decisions.appeal(marek.id, id, "other", "I was ill")).pauseChanged)
      assert.deepStrictEqual(yield* noDates, [])
      const { decisions: past } = yield* moderation.openCase("Ola", marek.id)
      assert.strictEqual(past[0]?.measure, "noDates")
      assert.lengthOf(past[0]?.cancelled ?? [], 3)

      yield* TestClock.adjust("3 days")
      yield* moderation.decideAppeal("Ola", id, false)
      assert.isTrue((yield* decisions.markRead(marek.id, [id], [])).pauseChanged)
      const until = (yield* now) + Duration.toMillis("5 days")
      assert.deepStrictEqual(yield* noDates, [{ by: marek.id, until }])

      for (let times = 0; times < 3; times++) yield* cancels()
      const again = (yield* news)[0]?.id
      if (again === undefined) return assert.fail("There is no second decision")
      yield* decisions.appeal(marek.id, again, "other", "")
      yield* moderation.decideAppeal("Ola", again, true)
      yield* decisions.markRead(marek.id, [again], [])
      assert.deepStrictEqual(yield* noDates, [{ by: marek.id, until }])
    }).pipe(Effect.scoped),
  )
})
