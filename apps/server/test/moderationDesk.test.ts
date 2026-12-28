import { assert, describe, it } from "@effect/vitest"
import { DateId, PhotoId } from "@tact/api"
import { Clock, Effect } from "effect"
import { TestClock } from "effect/testing"
import { newDecisionId } from "../src/region.ts"
import { phoneOf } from "./startAccounts.ts"
import { startFeed } from "./startFeed.ts"

/** Marek reported Ania for threats, and Ola is the moderator. */
const start = Effect.gen(function* () {
  const all = yield* startFeed
  const { accounts, later, marek, moderation, reports, seenIn } = all
  const ania = yield* all.join("woman", ["man"])
  yield* seenIn(marek.id)
  yield* reports.add(marek.id, { about: ania.id, reason: "threats", note: "Help" })
  const openCase = Effect.orDie(moderation.openCase("Ola", ania.id))
  const reportIds = Effect.map(openCase, (its) => its.reports.map(({ id }) => id))
  const decide = Effect.fnUntraced(function* (
    measure: "warning" | "closed" | null,
    id = newDecisionId(),
  ) {
    const answer = { reports: yield* reportIds, measure, rule: "threats", note: "Why" } as const
    yield* later.decide("Ola", { id, about: ania.id, answer: { _tag: "Case", ...answer } })
    return id
  })
  const cases = Effect.map(moderation.queue, (queue) => queue.cases.length)
  const me = accounts.look(ania.id)
  const did = Effect.map(moderation.log(null), (log) =>
    log.filter((each) => each.did !== "openedCase").map((each) => [each.did, each.outcome]),
  )
  return { ...all, ania, cases, decide, did, me, openCase }
})

describe("a decision of a moderator", () => {
  it.effect("is carried out after five minutes, and not before", () =>
    Effect.gen(function* () {
      const { cases, count, decide, did, later, me } = yield* start
      const id = yield* decide("closed")
      yield* decide("closed", id)
      assert.strictEqual(yield* cases, 0)
      const [waiting] = yield* later.waiting
      assert.deepInclude(waiting, { id, by: "Ola", what: "case", outcome: "closed" })
      yield* TestClock.adjust("299 seconds")
      yield* later.carryOut
      assert.isNull((yield* me).decision)

      yield* TestClock.adjust("1 second")
      yield* later.carryOut
      assert.strictEqual((yield* me).decision?.measure, "closed")
      assert.strictEqual(yield* count("waiting_decisions"), 0)
      assert.deepStrictEqual(yield* did, [["decidedCase", "closed"]])
      // The page sends it again when it didn't hear back.
      yield* decide("closed", id)
      assert.strictEqual(yield* count("waiting_decisions"), 0)
    }).pipe(Effect.scoped),
  )

  it.effect("can be taken back until then, and the question is there again", () =>
    Effect.gen(function* () {
      const { cases, decide, did, later, me } = yield* start
      const id = yield* decide("warning")
      yield* TestClock.adjust("4 minutes")
      yield* later.takeBack("Ola", id)
      assert.strictEqual(yield* cases, 1)
      assert.deepStrictEqual(yield* did, [["tookBack", "warning"]])
      yield* TestClock.adjust("1 hour")
      yield* later.carryOut
      assert.isNull((yield* me).decision)

      const second = yield* decide("warning")
      yield* TestClock.adjust("5 minutes")
      assert.strictEqual(
        (yield* Effect.flip(later.takeBack("Ola", second)))._tag,
        "NothingToDecide",
      )
    }).pipe(Effect.scoped),
  )

  it.effect("counts once when two moderators answer, and a new report still comes in", () =>
    Effect.gen(function* () {
      const { ania, cases, decide, join, reports, seenIn } = yield* start
      yield* decide("warning")
      assert.strictEqual((yield* Effect.flip(decide(null)))._tag, "NothingToDecide")
      const jan = yield* join("man", ["woman"])
      yield* seenIn(jan.id)
      yield* reports.add(jan.id, { about: ania.id, reason: "under18", note: "" })
      assert.strictEqual(yield* cases, 1)
      yield* decide("closed")
      assert.strictEqual(yield* cases, 0)
    }).pipe(Effect.scoped),
  )

  it.effect("is dropped when the material was locked in the meantime", () =>
    Effect.gen(function* () {
      const { ania, count, decide, later, me, moderation } = yield* start
      yield* decide("warning")
      yield* moderation.lockMaterial("Ola", newDecisionId(), ania.id)
      yield* TestClock.adjust("5 minutes")
      yield* later.carryOut
      assert.strictEqual(yield* count("waiting_decisions"), 0)
      assert.strictEqual((yield* me).decision?.measure, "closed")
    }).pipe(Effect.scoped),
  )

  it.effect("works the same for appeals and missed dates", () =>
    Effect.gen(function* () {
      const { ania, decide, decisions, later, marek, me, missedDates, moderation } = yield* start
      const id = yield* decide("closed")
      yield* TestClock.adjust("5 minutes")
      yield* later.carryOut
      yield* decisions.appeal(ania.id, id, "joke", "")
      const about = ania.id
      const answer = { _tag: "Appeal", decision: id, reversed: true } as const
      yield* later.decide("Ola", { id: newDecisionId(), about, answer })
      assert.lengthOf((yield* moderation.queue).appeals, 0)
      const again = later.decide("Ewa", { id: newDecisionId(), about, answer })
      assert.strictEqual((yield* Effect.flip(again))._tag, "NothingToDecide")
      yield* TestClock.adjust("5 minutes")
      yield* later.carryOut
      assert.strictEqual((yield* me).decision, null)

      // The first one is only a warning. Then a moderator has to look.
      const misses = Effect.fnUntraced(function* () {
        const startsAt = yield* Clock.currentTimeMillis
        const date = DateId.make(crypto.randomUUID())
        const at = { startsAt, hereAt: startsAt, saidAt: startsAt, leftAt: null }
        yield* missedDates.note({ date, about, saidBy: marek.id, place: "Café", ...at })
        yield* TestClock.adjust("1 day")
        yield* missedDates.answer(about, date, "missed")
        const news = (yield* decisions.newsFor(about)).decisions.map((each) => each.id)
        yield* decisions.markRead(about, news, [])
        return date
      })
      yield* misses()
      const date = yield* misses()
      assert.lengthOf((yield* moderation.queue).missed, 1)
      const counts = { _tag: "Missed", date, counts: true } as const
      yield* later.decide("Ola", { id: newDecisionId(), about, answer: counts })
      assert.lengthOf((yield* moderation.queue).missed, 0)
      yield* TestClock.adjust("5 minutes")
      yield* later.carryOut
      const [pause] = (yield* decisions.newsFor(about)).decisions
      assert.strictEqual(pause?.measure, "noMessages")
    }).pipe(Effect.scoped),
  )
})

describe("locked material", () => {
  it.effect("stays on the list until the police know", () =>
    Effect.gen(function* () {
      const { ania, lockedPeople, moderation, did } = yield* start
      yield* moderation.lockMaterial("Ola", newDecisionId(), ania.id)
      assert.lengthOf(yield* lockedPeople.waiting, 1)
      yield* lockedPeople.remindLater(ania.id)
      assert.lengthOf(yield* lockedPeople.waiting, 0)
      yield* TestClock.adjust("1 hour")
      assert.lengthOf(yield* lockedPeople.waiting, 1)
      yield* lockedPeople.told("Ola", ania.id)
      assert.lengthOf(yield* lockedPeople.waiting, 0)
      const late = lockedPeople.unlock("Ola", ania.id)
      assert.strictEqual((yield* Effect.flip(late))._tag, "NothingToDecide")
      assert.strictEqual((yield* did)[0]?.[0], "toldPolice")
    }).pipe(Effect.scoped),
  )

  it.effect("can turn out to be a mistake, for five minutes", () =>
    Effect.gen(function* () {
      const { ania, cases, count, lockedPeople, me, moderation, openCase, photos, sql } =
        yield* start
      const before = yield* openCase
      const [file] = before.now?.files ?? []
      yield* photos.decide(PhotoId.make(file?.id ?? ""), "blurred")
      yield* moderation.lockMaterial("Ola", newDecisionId(), ania.id)
      assert.strictEqual(yield* cases, 0)
      yield* lockedPeople.unlock("Ola", ania.id)

      assert.isNull((yield* me).decision)
      assert.strictEqual(yield* cases, 1)
      assert.strictEqual(yield* count("decisions"), 0)
      assert.strictEqual(yield* count("banned_logins"), 0)
      const after = yield* openCase
      assert.isFalse(after.locked)
      assert.strictEqual(after.now?.files[0]?.state, "blurred")
      // The copy for the police goes with the next clean-up.
      yield* moderation.cleanUp
      const own = yield* sql`SELECT files FROM reports WHERE from_id = 'moderator'`
      assert.isTrue(own.every(({ files }) => files === "[]"))
      const { reports } = yield* openCase
      assert.lengthOf(
        reports.filter(({ closedAt }) => closedAt === null),
        1,
      )
    }).pipe(Effect.scoped),
  )

  it.effect("stays locked after that", () =>
    Effect.gen(function* () {
      const { ania, lockedPeople, me, moderation } = yield* start
      yield* moderation.lockMaterial("Ola", newDecisionId(), ania.id)
      yield* TestClock.adjust("5 minutes")
      const late = yield* Effect.flip(lockedPeople.unlock("Ola", ania.id))
      assert.strictEqual(late._tag, "NothingToDecide")
      assert.strictEqual((yield* me).decision?.measure, "closed")
    }).pipe(Effect.scoped),
  )
})

describe("the people on the page", () => {
  it.effect("have names only when they have a case, and never a login", () =>
    Effect.gen(function* () {
      const { accounts, ania, knownPeople, marek, moderation } = yield* start
      const found = yield* knownPeople.among([ania.id, marek.id])
      assert.deepStrictEqual(
        found.map(({ id, name }) => [id, name]),
        [[ania.id, "Ania"]],
      )
      assert.isNotNull(found[0]?.photo)
      assert.deepStrictEqual(yield* moderation.findPeople("Ola", phoneOf(1)), [])
      for (const who of [phoneOf(2), ania.id]) {
        const people = yield* moderation.findPeople("Ola", who)
        assert.strictEqual(people[0]?.name, "Ania")
        assert.notInclude(JSON.stringify(people), phoneOf(2))
      }

      // Then only the copy in the report still knows it.
      yield* accounts.deleteAccount(ania.id)
      const [gone] = yield* knownPeople.among([ania.id])
      assert.deepStrictEqual(gone, { id: ania.id, name: "Ania", photo: null })
    }).pipe(Effect.scoped),
  )

  it.effect("show no photo once the material is locked", () =>
    Effect.gen(function* () {
      const { ania, knownPeople, moderation } = yield* start
      yield* moderation.lockMaterial("Ola", newDecisionId(), ania.id)
      assert.isNull((yield* knownPeople.among([ania.id]))[0]?.photo)
    }).pipe(Effect.scoped),
  )

  it.effect("are found in the log by their name or by the reason", () =>
    Effect.gen(function* () {
      const { decide, later, moderation, openCase } = yield* start
      yield* decide("warning")
      yield* TestClock.adjust("5 minutes")
      yield* later.carryOut
      yield* openCase
      const count = (words: string, opened = false) =>
        Effect.map(moderation.log(null, { words, opened }), (all) => all.length)
      assert.strictEqual(yield* count(""), 1)
      assert.isAbove(yield* count("", true), 1)
      assert.strictEqual(yield* count("ani"), 1)
      assert.strictEqual(yield* count("WARN"), 1)
      assert.strictEqual(yield* count("Marek"), 0)
      assert.strictEqual(yield* count("%"), 0)
    }).pipe(Effect.scoped),
  )
})
