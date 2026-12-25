import { SqliteClient } from "@effect/sql-sqlite-node"
import { assert, it } from "@effect/vitest"
import { REQUESTS_A_MINUTE, SEARCH_LIMITS, UserId } from "@tact/api"
import { Context, Duration, Effect, Layer, Ref } from "effect"
import { TestClock } from "effect/testing"
import { CounterHost, MessageCounter } from "../src/chat/MessageCounter.ts"
import { makeRequestLimit } from "../src/chat/requestLimit.ts"

const startCounter = Effect.gen(function* () {
  const alarm = yield* Ref.make(0)
  const wiped = yield* Ref.make(false)
  const stuck = yield* Ref.make(false)
  const host = CounterHost.of({
    setAlarm: (at) => Ref.set(alarm, at),
    wipe: Effect.flatMap(Ref.get(stuck), (isStuck) =>
      isStuck ? Effect.die("Out of order") : Ref.set(wiped, true),
    ),
  })
  const services = yield* Layer.build(
    MessageCounter.layer.pipe(
      Layer.provide([
        Layer.succeed(CounterHost, host),
        SqliteClient.layer({ filename: ":memory:" }),
      ]),
    ),
  )
  return { ...Context.get(services, MessageCounter), alarm, stuck, wiped }
})

it.effect("takes 40 messages a minute over all chats", () =>
  Effect.gen(function* () {
    const { count } = yield* startCounter
    assert.strictEqual(yield* count, 0)
    yield* TestClock.adjust("50 seconds")
    for (let n = 2; n <= 40; n++) assert.strictEqual(yield* count, 0)
    assert.strictEqual(yield* count, 10_000)
    yield* TestClock.adjust("10 seconds")
    assert.strictEqual(yield* count, 0)
    assert.strictEqual(yield* count, 50_000)
  }).pipe(Effect.scoped),
)

it.effect("takes 2000 messages a day over all chats, also after cleaning up", () =>
  Effect.gen(function* () {
    const { count, onAlarm } = yield* startCounter
    yield* count
    yield* TestClock.adjust("23 hours")
    for (let n = 2; n <= 2000; n++) {
      assert.strictEqual(yield* count, 0)
      yield* TestClock.adjust("1600 millis")
    }
    const wait = yield* count
    assert.strictEqual(wait, Duration.toMillis("1 hour") - 1999 * 1600)
    yield* TestClock.adjust(wait)
    yield* onAlarm
    assert.strictEqual(yield* count, 0)
    assert.isAbove(yield* count, Duration.toMillis("22 hours"))
  }).pipe(Effect.scoped),
)

it.effect("forgets everything after a quiet day", () =>
  Effect.gen(function* () {
    const { count, onAlarm, alarm, stuck, wiped } = yield* startCounter
    yield* count
    assert.strictEqual(yield* Ref.get(alarm), Duration.toMillis("1 day"))
    yield* TestClock.adjust("12 hours")
    yield* count
    yield* TestClock.adjust("12 hours")
    yield* onAlarm
    assert.isFalse(yield* Ref.get(wiped))
    yield* TestClock.adjust("1 day")
    yield* Ref.set(stuck, true)
    yield* onAlarm
    assert.isFalse(yield* Ref.get(wiped))
    // It rings again soon, instead of never.
    assert.strictEqual(
      yield* Ref.get(alarm),
      Duration.toMillis("2 days") + Duration.toMillis("1 minute"),
    )
    yield* Ref.set(stuck, false)
    yield* onAlarm
    assert.isTrue(yield* Ref.get(wiped))
  }).pipe(Effect.scoped),
)

it.effect("notices a flood of requests that store nothing", () =>
  Effect.gen(function* () {
    const isTooFast = makeRequestLimit()
    const [ania, marek] = [1, 2].map((n) =>
      UserId.make(`eu_user_a0000000-0000-4000-8000-00000000000${n}`),
    )
    for (let n = 1; n <= REQUESTS_A_MINUTE; n++) assert.isFalse(yield* isTooFast(ania as UserId))
    assert.isTrue(yield* isTooFast(ania as UserId))
    assert.isFalse(yield* isTooFast(marek as UserId))
    yield* TestClock.adjust("1 minute")
    assert.isFalse(yield* isTooFast(ania as UserId))
  }),
)

it.effect("counts searches for places apart from messages", () =>
  Effect.gen(function* () {
    const { count, countSearch, onAlarm, wiped } = yield* startCounter
    for (let n = 1; n <= SEARCH_LIMITS[0].searches; n++) {
      assert.strictEqual(yield* countSearch, 0)
    }
    assert.isAbove(yield* countSearch, 0)
    assert.strictEqual(yield* count, 0)
    yield* TestClock.adjust("1 minute")
    assert.strictEqual(yield* countSearch, 0)
    yield* TestClock.adjust(Duration.hours(23))
    yield* onAlarm
    assert.isFalse(yield* Ref.get(wiped))
    yield* TestClock.adjust(Duration.hours(1))
    yield* onAlarm
    assert.isTrue(yield* Ref.get(wiped))
  }).pipe(Effect.scoped),
)
