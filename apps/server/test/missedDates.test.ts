import { assert, describe, it } from "@effect/vitest"
import { DateId, type DecisionId, MessageId, type MissedAnswer, type UserId } from "@tact/api"
import { Context, Duration, Effect, Layer } from "effect"
import { SqlClient } from "effect/sql"
import { TestClock } from "effect/testing"
import { ChatDirectory } from "../src/chat/ChatDirectory.ts"
import { newDecisionId } from "../src/region.ts"
import { MissedDates } from "../src/safety/MissedDates.ts"
import { startFeed } from "./startFeed.ts"

const DAY = Duration.toMillis("1 day")

/** Marek is the one who doesn't come. */
const start = Effect.gen(function* () {
  const all = yield* startFeed
  const { decisions, marek, missedDates, now, sql } = all
  const directory = Context.get(
    yield* Layer.build(
      ChatDirectory.layer.pipe(Layer.provide(Layer.succeed(SqlClient.SqlClient, sql))),
    ),
    ChatDirectory,
  )
  /** Someone waits for him now, and says so. */
  const waitsInVain = Effect.fnUntraced(function* (saidBy: UserId, about = marek.id) {
    const date = DateId.make(crypto.randomUUID())
    const startsAt = yield* now
    const times = { startsAt, hereAt: startsAt, saidAt: startsAt, leftAt: null }
    yield* missedDates.note({ date, about, saidBy, place: "By the river", ...times })
    return date
  })
  const news = decisions.newsFor(marek.id)
  /** Someone waits in vain, and a day later he answers. */
  const missesDate = Effect.fnUntraced(function* (saidBy: UserId, answer: MissedAnswer) {
    const date = yield* waitsInVain(saidBy)
    yield* TestClock.adjust("24 hours")
    yield* missedDates.answer(marek.id, date, answer)
    return date
  })
  const readAll = Effect.gen(function* () {
    const ids = (yield* news).decisions.map(({ id }) => id)
    return yield* decisions.markRead(marek.id, ids, [])
  })
  const decide = (date: DateId, counts: boolean, id: DecisionId = newDecisionId()) =>
    missedDates.decide("Ola", { id, date, counts })
  const quietUntil = Effect.map(all.accounts.look(marek.id), (me) => me.quietUntil)
  return {
    ...all,
    decide,
    directory,
    missesDate,
    news,
    quietUntil,
    readAll,
    waitsInVain,
    ania: yield* all.join("woman", ["man"]),
    ola: yield* all.join("woman", ["man"]),
  }
})

describe("a missed date", () => {
  it.effect("is asked about the next day, and the first one is a warning", () =>
    Effect.gen(function* () {
      const { ania, decisions, marek, missedDates, moderation, news, now, waitsInVain } =
        yield* start
      const startsAt = yield* now
      const id = yield* waitsInVain(ania.id)
      yield* TestClock.adjust("23 hours")
      yield* missedDates.answer(marek.id, id, "missed")
      assert.deepStrictEqual((yield* news).missed, [])
      yield* TestClock.adjust("1 hour")
      assert.deepStrictEqual((yield* news).missed, [{ id, startsAt, place: "By the river" }])
      assert.deepStrictEqual((yield* decisions.newsFor(ania.id)).missed, [])
      yield* missedDates.answer(ania.id, id, "missed")
      assert.deepStrictEqual((yield* news).decisions, [])

      yield* missedDates.answer(marek.id, id, "missed")
      yield* missedDates.answer(marek.id, id, "notSafe")
      const { decisions: found, missed } = yield* news
      assert.deepStrictEqual(missed, [])
      assert.lengthOf(found, 1)
      assert.deepInclude(found[0], {
        measure: "missedDate",
        rule: "missedDate",
        automatic: true,
        missedAt: startsAt,
        pause: null,
        appeal: "possible",
      })
      assert.deepStrictEqual((yield* moderation.queue).missed, [])
      assert.notInclude(JSON.stringify(yield* news), ania.id)
    }).pipe(Effect.scoped),
  )

  it.effect("again within a month means no messages for a day, once a moderator agrees", () =>
    Effect.gen(function* () {
      const all = yield* start
      const { ania, decide, directory, marek, missesDate, moderation, news, now, ola } = all
      yield* missesDate(ania.id, "missed")
      yield* all.readAll
      const second = yield* missesDate(ola.id, "missed")
      assert.deepStrictEqual((yield* news).decisions, [])
      assert.deepInclude((yield* moderation.queue).missed[0], { about: marek.id, dates: 1 })
      const { missed } = yield* moderation.openCase("Ola", marek.id)
      assert.deepInclude(missed[0], { date: second, saidBy: ola.id, answer: "missed", next: "day" })
      assert.deepInclude(missed[1], { counts: true, next: null })

      const id = newDecisionId()
      yield* decide(second, true, id)
      yield* decide(second, true, id)
      assert.strictEqual((yield* Effect.flip(decide(second, false)))._tag, "NothingToDecide")
      assert.deepStrictEqual((yield* moderation.queue).missed, [])
      const log = yield* moderation.log(null)
      assert.deepInclude(log[0], { did: "decidedMissed", outcome: "day", moderator: "Ola" })
      assert.lengthOf(log, 2)

      // It begins when he reads it, however long that takes.
      yield* TestClock.adjust("3 days")
      const pause = { lasts: DAY, left: DAY, until: null }
      assert.deepInclude((yield* news).decisions[0], { measure: "noMessages", automatic: false })
      assert.deepStrictEqual((yield* news).decisions[0]?.pause, pause)
      assert.isNull(yield* all.quietUntil)
      assert.isTrue((yield* all.readAll).pauseChanged)
      const until = (yield* now) + DAY
      assert.strictEqual(yield* all.quietUntil, until)
      assert.deepStrictEqual(yield* directory.standingOf([ania, marek]), { quietUntil: until })
      const note = { id: MessageId.make(crypto.randomUUID()), text: "Hi" }
      yield* all.seenIn(marek.id)
      const refused = yield* Effect.flip(all.likes.sendNote(marek, ania.id, note))
      assert.strictEqual(refused.reason, "quiet")
      yield* TestClock.adjust("24 hours")
      assert.isNull(yield* all.quietUntil)
      assert.strictEqual(yield* directory.standingOf([ania, marek]), "open")

      const third = yield* missesDate(ania.id, "missed")
      assert.deepInclude((yield* moderation.openCase("Ola", marek.id)).missed[0], { next: "week" })
      yield* decide(third, true)
      assert.strictEqual((yield* news).decisions[0]?.pause?.lasts, 7 * DAY)
    }).pipe(Effect.scoped),
  )

  it.effect("counts for a month, and only if they were warned before it", () =>
    Effect.gen(function* () {
      const { ania, marek, missedDates, missesDate, news, ola, readAll, waitsInVain } = yield* start
      const one = yield* waitsInVain(ania.id)
      const two = yield* waitsInVain(ola.id)
      yield* TestClock.adjust("24 hours")
      yield* missedDates.answer(marek.id, one, "missed")
      yield* readAll
      yield* missedDates.answer(marek.id, two, "missed")
      assert.strictEqual((yield* news).decisions[0]?.measure, "missedDate")
      yield* readAll
      yield* TestClock.adjust("30 days")
      yield* missesDate(ania.id, "missed")
      assert.strictEqual((yield* news).decisions[0]?.measure, "missedDate")
    }).pipe(Effect.scoped),
  )

  it.effect("is believed not to be one, unless two people waited", () =>
    Effect.gen(function* () {
      const { ania, decide, marek, missesDate, moderation, news, ola } = yield* start
      for (const answer of ["calledOff", "notSafe", "calledOff", "wasThere", "wasThere"] as const) {
        yield* missesDate(ania.id, answer)
      }
      assert.deepStrictEqual((yield* moderation.queue).missed, [])
      const date = yield* missesDate(ola.id, "wasThere")
      assert.deepInclude((yield* moderation.openCase("Ola", marek.id)).missed[0], {
        next: "warning",
      })
      assert.deepStrictEqual((yield* news).decisions, [])
      yield* decide(date, false)
      assert.deepStrictEqual(yield* news, { decisions: [], answers: [], missed: [] })
      const again = yield* missesDate(ola.id, "wasThere")
      yield* decide(again, true)
      assert.deepInclude((yield* news).decisions[0], { measure: "missedDate", automatic: false })
    }).pipe(Effect.scoped),
  )

  it.effect("can be looked at again, and they can write until that is answered", () =>
    Effect.gen(function* () {
      const all = yield* start
      const { ania, decide, decisions, marek, missesDate, moderation, news, now, ola } = all
      yield* missesDate(ania.id, "missed")
      yield* all.readAll
      const id = newDecisionId()
      yield* decide(yield* missesDate(ola.id, "missed"), true, id)
      yield* all.readAll
      yield* TestClock.adjust("6 hours")
      const appealed = yield* decisions.appeal(marek.id, id, "other", "The tram broke down")
      assert.isTrue(appealed.pauseChanged)
      assert.isNull(yield* all.quietUntil)
      // Reading it again meanwhile doesn't begin it again.
      assert.isFalse((yield* decisions.markRead(marek.id, [id], [])).pauseChanged)
      yield* TestClock.adjust("2 days")
      yield* moderation.decideAppeal("Marta", id, false)
      assert.isNull(yield* all.quietUntil)
      assert.deepInclude((yield* news).decisions[0], { id, appeal: "rejected" })
      yield* all.readAll
      assert.strictEqual(yield* all.quietUntil, (yield* now) + 0.75 * DAY)

      // A reversed one never happened: the next one is the second again.
      yield* TestClock.adjust("1 day")
      const third = newDecisionId()
      yield* decide(yield* missesDate(ania.id, "missed"), true, third)
      yield* decisions.appeal(marek.id, third, "other", "")
      yield* moderation.decideAppeal("Marta", third, true)
      assert.isFalse((yield* all.readAll).pauseChanged)
      yield* missesDate(ola.id, "missed")
      assert.deepInclude((yield* moderation.openCase("Ola", marek.id)).missed[0], { next: "week" })
      assert.deepInclude((yield* moderation.openCase("Ola", marek.id)).missed[1], { counts: false })
    }).pipe(Effect.scoped),
  )

  it.effect("is forgotten when nobody needs it any more", () =>
    Effect.gen(function* () {
      const all = yield* start
      const { accounts, ania, count, marek, missedDates, missesDate, ola, waitsInVain } = all
      const late = yield* waitsInVain(ola.id)
      yield* missedDates.takeBack(late)
      assert.strictEqual(yield* count("missed_dates"), 0)
      yield* waitsInVain(ola.id)
      yield* missesDate(ola.id, "calledOff")
      yield* missesDate(ania.id, "missed")
      yield* all.readAll
      yield* missedDates.cleanUp
      assert.strictEqual(yield* count("missed_dates"), 3)
      yield* TestClock.adjust("30 days")
      assert.deepStrictEqual((yield* all.news).missed, [])
      yield* missedDates.cleanUp
      assert.strictEqual(yield* count("missed_dates"), 1)
      yield* TestClock.adjust("154 days")
      yield* missedDates.cleanUp
      assert.strictEqual(yield* count("missed_dates"), 0)

      yield* waitsInVain(ania.id)
      yield* accounts.deleteAccount(marek.id)
      assert.strictEqual(yield* count("missed_dates"), 0)
    }).pipe(Effect.scoped),
  )

  it.effect("still counts after a late appeal, or when it is read again", () =>
    Effect.gen(function* () {
      for (const late of ["appeal", "rejected", "read"] as const) {
        const all = yield* start
        const { ania, decisions, marek, missedDates, moderation, ola, waitsInVain } = all
        yield* all.missesDate(ania.id, "missed")
        const [warning] = (yield* all.news).decisions
        assert.exists(warning)
        yield* all.readAll
        yield* TestClock.adjust("2 days")
        const date = yield* waitsInVain(ola.id)
        yield* TestClock.adjust("1 day")
        if (late === "read") yield* decisions.markRead(marek.id, [warning.id], [])
        else yield* moderation.writeDownAppeal("Ola", warning.id, "I was ill")
        if (late === "rejected") yield* moderation.decideAppeal("Marta", warning.id, false)
        yield* missedDates.answer(marek.id, date, "missed")
        assert.nestedPropertyVal(yield* missedDates.factsAbout(marek.id), "0.next", "day", late)
      }
    }).pipe(Effect.scoped),
  )

  it.effect("still counts when the one who waited deletes the account", () =>
    Effect.gen(function* () {
      const { accounts, ania, marek, missedDates, missesDate, ola, readAll } = yield* start
      yield* missesDate(ania.id, "missed")
      yield* readAll
      yield* accounts.deleteAccount(ania.id)
      yield* missesDate(ola.id, "missed")
      const [second, first] = yield* missedDates.factsAbout(marek.id)
      assert.deepInclude(second, { saidBy: ola.id, next: "day" })
      assert.deepInclude(first, { saidBy: null, counts: true })
    }).pipe(Effect.scoped),
  )

  it.effect("is forgotten when nobody decides, or nobody reads the decision", () =>
    Effect.gen(function* () {
      const { ania, count, missedDates, missesDate, ola } = yield* start
      yield* missesDate(ania.id, "missed")
      yield* missesDate(ola.id, "wasThere")
      assert.strictEqual((yield* missedDates.waiting).length, 1)
      yield* TestClock.adjust("29 days")
      yield* missedDates.cleanUp
      assert.strictEqual(yield* count("missed_dates"), 2)
      yield* TestClock.adjust("1 day")
      yield* missedDates.cleanUp
      assert.strictEqual(yield* count("missed_dates"), 1)
      yield* TestClock.adjust("154 days")
      yield* missedDates.cleanUp
      assert.strictEqual(yield* count("missed_dates"), 0)
    }).pipe(Effect.scoped),
  )

  it.effect("waits for a moderator again when what follows was never stored", () =>
    Effect.gen(function* () {
      const { ania, decide, marek, missedDates, missesDate, news, ola, readAll, sql } = yield* start
      yield* missesDate(ania.id, "missed")
      yield* readAll
      const date = yield* missesDate(ola.id, "missed")
      yield* sql`UPDATE missed_dates SET counts = 1, decision_id = 'lost' WHERE date_id = ${date}`
      assert.strictEqual((yield* missedDates.waiting).length, 1)
      assert.nestedPropertyVal(yield* missedDates.factsAbout(marek.id), "0.next", "day")
      yield* decide(date, true)
      assert.deepStrictEqual(yield* missedDates.waiting, [])
      assert.nestedPropertyVal(yield* news, "decisions.0.measure", "noMessages")
    }).pipe(Effect.scoped),
  )

  it.effect("is nothing for the demo account, and while it is switched off", () =>
    Effect.gen(function* () {
      const { ania, count, marek, ola, sql, waitsInVain } = yield* start
      yield* sql`UPDATE profiles SET demo = 1 WHERE user_id = ${ania.id}`
      yield* waitsInVain(ania.id)
      yield* waitsInVain(marek.id, ania.id)
      assert.strictEqual(yield* count("missed_dates"), 0)

      const date = yield* waitsInVain(ola.id)
      yield* TestClock.adjust("1 day")
      const off = Context.get(
        yield* Layer.build(
          MissedDates.layer({ isOn: false }).pipe(
            Layer.provide(Layer.succeed(SqlClient.SqlClient, sql)),
          ),
        ),
        MissedDates,
      )
      assert.deepStrictEqual(yield* off.questionsFor(marek.id), [])
      yield* off.answer(marek.id, date, "missed")
      assert.strictEqual(yield* count("decisions"), 0)
    }).pipe(Effect.scoped),
  )
})
