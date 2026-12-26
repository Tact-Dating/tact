import { assert, describe, it } from "@effect/vitest"
import { DAY_TASTES, FEED_STEP, type UserId } from "@tact/api"
import { Clock, Duration, Effect } from "effect"
import { TestClock } from "effect/testing"
import type { ScoreKind } from "../src/feed/Scores.ts"
import {
  FIT,
  MIDDLE_POINTS,
  PICKS,
  SCORE_SINCE_CONSENT,
  type ScoreFacts,
  scoreOf,
} from "../src/feed/score.ts"
import { startFeed, startFeedWithScores } from "./startFeed.ts"

const newPerson: ScoreFacts = {
  answered: 0,
  ignored: 0,
  came: 0,
  missed: false,
  badges: 0,
  photos: 3,
  hasVideo: true,
  hasLine: true,
  hasPicks: true,
  reports: 0,
  blockers: 0,
  liked: 0,
  skipped: 0,
  waiting: 0,
}
/** With the points of someone who was here today. */
const scoreWith = (facts: Partial<ScoreFacts>) => scoreOf({ ...newPerson, ...facts }).points + 10

const start = Effect.gen(function* () {
  const all = yield* startFeedWithScores
  let last = 0
  const note = Effect.fnUntraced(function* (person: UserId, kind: ScoreKind, times = 1) {
    const at = yield* Clock.currentTimeMillis
    for (let nth = 0; nth < times; nth++) {
      yield* all.scores.note({ id: `note-${last++}`, person, kind, at })
    }
  })
  const partsOf = Effect.fnUntraced(function* (id: UserId) {
    yield* all.scores.cleanUp
    return (yield* all.scores.all).find((each) => each.id === id)?.parts
  })
  return { ...all, note, partsOf }
})

describe("a score", () => {
  it("is what the plan says in its examples", () => {
    assert.strictEqual(scoreWith({ answered: 9, ignored: 1, came: 2, badges: 1 }), 84)
    assert.strictEqual(scoreWith({}), 55)
    assert.strictEqual(scoreWith({ answered: 2, ignored: 8 }), 47)
    const oneThing = { photos: 1, hasVideo: false, hasLine: false, hasPicks: false }
    assert.strictEqual(scoreWith(oneThing), 37)
  })

  it("is 100 at most, and never better for having been liked", () => {
    const best = { answered: 10_000, came: 9, badges: 7, photos: 5 }
    assert.strictEqual(scoreWith(best), 100)
    assert.strictEqual(scoreWith({ waiting: 500 }), scoreWith({}))
    assert.strictEqual(scoreOf({ ...newPerson, waiting: 10 }).waiting, 0)
    assert.strictEqual(scoreOf({ ...newPerson, waiting: 15 }).waiting, 5)
    assert.strictEqual(scoreOf({ ...newPerson, waiting: 500 }).waiting, 30)
  })

  it("goes down for what others confirmed, and for liking everyone", () => {
    const parts = (facts: Partial<ScoreFacts>) => scoreOf({ ...newPerson, ...facts }).parts
    assert.strictEqual(parts({ came: 2, missed: true }).dates, 0)
    assert.strictEqual(parts({ reports: 1 }).reports, -20)
    assert.strictEqual(parts({ blockers: 2 }).blocks, 0)
    assert.strictEqual(parts({ blockers: 3 }).blocks, -10)
    assert.strictEqual(parts({ liked: 40, skipped: 10 }).likes, 0)
    assert.strictEqual(parts({ liked: 41, skipped: 9 }).likes, -10)
    assert.strictEqual(parts({ liked: 49, skipped: 0 }).likes, 0)
  })

  it.effect("comes from the database once a day, and forgets after 30 days", () =>
    Effect.gen(function* () {
      const { feeds, marek, note, partsOf, count, sql, women } = yield* start
      yield* note(marek.id, "answered", 5)
      yield* note(marek.id, "came")
      assert.deepInclude(yield* partsOf(marek.id), { answers: 30, dates: 10, photos: 2 })
      yield* note(marek.id, "ignored", 5)
      assert.deepInclude(yield* partsOf(marek.id), { answers: 30 })
      yield* TestClock.adjust("25 hours")
      assert.deepInclude(yield* partsOf(marek.id), { answers: 20 })

      const blockers = yield* women(3)
      for (const { id } of blockers) {
        yield* sql`INSERT INTO blocks (user_id, blocked_id, blocked_at)
          VALUES (${id}, ${marek.id}, ${yield* Clock.currentTimeMillis})`
      }
      yield* TestClock.adjust("25 hours")
      assert.deepInclude(yield* partsOf(marek.id), { blocks: -10 })

      yield* TestClock.adjust("30 days")
      yield* feeds.wasHere(marek.id)
      assert.deepInclude(yield* partsOf(marek.id), { answers: 20, dates: 5, blocks: 0 })
      assert.strictEqual(yield* count("score_notes"), 0)
    }).pipe(Effect.scoped),
  )

  it.effect("doesn't count a chat after which they blocked the other person", () =>
    Effect.gen(function* () {
      const { join, marek, note, partsOf, sql } = yield* start
      const ania = yield* join("woman", ["man"])
      yield* note(ania.id, "ignored")
      const now = yield* Clock.currentTimeMillis
      yield* sql`INSERT INTO ended_chats (user_id, other_id, name, unanswered, ended_at)
        VALUES (${ania.id}, ${marek.id}, 'Marek', 0, ${now})`
      assert.deepInclude(yield* partsOf(ania.id), { answers: 17 })
      yield* sql`INSERT INTO blocks (user_id, blocked_id, blocked_at)
        VALUES (${ania.id}, ${marek.id}, ${now})`
      yield* TestClock.adjust("25 hours")
      assert.deepInclude(yield* partsOf(ania.id), { answers: 20 })
    }).pipe(Effect.scoped),
  )

  it.effect("is not there for whoever objects", () =>
    Effect.gen(function* () {
      const { count, feeds, join, marek, note, partsOf, sql } = yield* start
      const ania = yield* join("woman", ["man"])
      yield* note(ania.id, "ignored", 9)
      assert.isDefined(yield* partsOf(ania.id))
      const now = yield* Clock.currentTimeMillis
      yield* sql`INSERT INTO score_objections (user_id, objected_at) VALUES (${ania.id}, ${now})`
      assert.isUndefined(yield* partsOf(ania.id))
      yield* note(ania.id, "ignored")
      assert.strictEqual(yield* count("score_notes"), 0)
      // 40 like everyone without a score, and 10 for today.
      assert.deepInclude((yield* feeds.explain(marek.id))[0], { id: ania.id, score: 50 })
    }).pipe(Effect.scoped),
  )

  it.effect("is not there for whoever withdrew the consent", () =>
    Effect.gen(function* () {
      const { accounts, count, join, note, partsOf } = yield* start
      const ania = yield* join("woman", ["man"])
      yield* note(ania.id, "ignored", 9)
      assert.isDefined(yield* partsOf(ania.id))
      yield* accounts.withdrawConsent(ania.me)
      assert.isUndefined(yield* partsOf(ania.id))
      assert.strictEqual(yield* count("score_notes"), 0)
      yield* note(ania.id, "ignored")
      assert.strictEqual(yield* count("score_notes"), 0)
    }).pipe(Effect.scoped),
  )

  it.effect("needs a consent that names the order, from both", () =>
    Effect.gen(function* () {
      const { count, feeds, join, marek, note, partsOf, seenIn, sql } = yield* start
      const ania = yield* join("woman", ["man"])
      const agreedBefore = (id: UserId) =>
        sql`UPDATE consents SET version = ${SCORE_SINCE_CONSENT - 1}
          WHERE user_id = ${id} AND about = 'matching'`
      const fit = Effect.map(feeds.explain(marek.id), ([first]) => first?.fit)
      const shared = FIT.hereFor + FIT.distanceUnknown
      assert.strictEqual(yield* fit, shared)
      yield* agreedBefore(ania.id)
      assert.strictEqual(yield* fit, FIT.notAgreed + FIT.distanceUnknown)
      yield* note(ania.id, "answered")
      assert.isUndefined(yield* partsOf(ania.id))
      assert.strictEqual(yield* count("score_notes"), 0)
      assert.deepInclude((yield* feeds.explain(marek.id))[0], { score: MIDDLE_POINTS + 10 })

      // Then the feed has the order from before, and is as full.
      yield* agreedBefore(marek.id)
      assert.lengthOf(yield* feeds.explain(marek.id), 0)
      assert.deepStrictEqual(yield* seenIn(marek.id), [ania.id])
    }).pipe(Effect.scoped),
  )

  it.effect("is not there without the switch", () =>
    Effect.gen(function* () {
      const { count, feeds, marek, scores, women } = yield* startFeed
      yield* women(2)
      const at = yield* Clock.currentTimeMillis
      yield* scores.note({ id: "note", person: marek.id, kind: "answered", at })
      yield* scores.cleanUp
      assert.strictEqual(yield* count("score_notes"), 0)
      assert.strictEqual(yield* count("scores"), 0)
      assert.lengthOf(yield* feeds.explain(marek.id), 0)
    }).pipe(Effect.scoped),
  )
})

describe("the feed with scores", () => {
  /** Nobody is a new joiner any more, but everyone was here today. */
  const makeOld = Effect.fnUntraced(function* ({ sql }: Effect.Success<typeof start>) {
    yield* sql`UPDATE profiles SET set_up_at = set_up_at - ${Duration.toMillis("30 days")}`
  })

  it.effect("picks new joiners, likers, a few by chance and the best", () =>
    Effect.gen(function* () {
      const all = yield* start
      const { feeds, marek, note, scores, seenIn, sql, women } = all
      const old = yield* women(30)
      const [liker, ...others] = old
      const best = others.slice(0, 5)
      for (const { id } of best) yield* note(id, "answered", 20)
      for (const { id } of others.slice(5)) yield* note(id, "ignored", 20)
      yield* scores.cleanUp
      yield* makeOld(all)
      yield* sql`INSERT INTO likes (from_id, to_id, liked_at)
        VALUES (${liker?.id ?? ""}, ${marek.id}, ${yield* Clock.currentTimeMillis})`
      const joined = yield* women(1)

      const why = yield* feeds.explain(marek.id)
      const by = (reason: string) => why.filter((each) => each.why === reason)
      assert.deepStrictEqual(
        by("new").map(({ id }) => id),
        joined.map(({ id }) => id),
      )
      assert.deepStrictEqual(
        by("likedThem").map(({ id }) => id),
        [liker?.id],
      )
      assert.lengthOf(by("random"), PICKS.random)
      assert.lengthOf(why, 31)

      const ten = yield* seenIn(marek.id)
      assert.lengthOf(ten, FEED_STEP)
      assert.strictEqual(ten[0], joined[0]?.id)
      if (!liker) return assert.fail("Thirty were asked for")
      for (const { id } of [liker, ...best]) assert.include(ten, id)
    }).pipe(Effect.scoped),
  )

  it.effect("has at most three likers before the rest, whoever waits longest first", () =>
    Effect.gen(function* () {
      const all = yield* start
      const { feeds, marek, sql, women } = all
      const likers = yield* women(5)
      yield* makeOld(all)
      const now = yield* Clock.currentTimeMillis
      for (const [nth, { id }] of likers.entries()) {
        yield* sql`INSERT INTO likes (from_id, to_id, liked_at)
          VALUES (${id}, ${marek.id}, ${now - nth})`
      }
      const why = yield* feeds.explain(marek.id)
      const first = why.filter((each) => each.why === "likedThem").map(({ id }) => id)
      assert.sameMembers(
        first,
        likers.slice(2).map(({ id }) => id),
      )
      assert.lengthOf(why, 5)
    }).pipe(Effect.scoped),
  )

  it.effect("ranks by how well two people fit, and has skipped people last", () =>
    Effect.gen(function* () {
      const all = yield* start
      const { feeds, marek, profiles, women } = all
      const [close, far, skipped] = yield* women(3)
      if (!close || !far || !skipped) return assert.fail("Three were asked for")
      yield* makeOld(all)
      const tastes = DAY_TASTES.slice(0, 4)
      yield* profiles.save(marek.id, { languages: ["pl", "en"], tastes })
      yield* profiles.save(close.id, { languages: ["en"], tastes })
      yield* profiles.save(skipped.id, { languages: ["pl"] })
      yield* profiles.save(far.id, { hereFor: null })
      yield* feeds.setSquare(marek.id, { north: 5000, east: 1200 })
      yield* feeds.setSquare(close.id, { north: 5001, east: 1200 })
      const fits = new Map((yield* feeds.explain(marek.id)).map((each) => [each.id, each.fit]))
      assert.strictEqual(fits.get(close.id), 40 + 24 + 20 + 16)
      assert.strictEqual(fits.get(far.id), 10)
      assert.strictEqual(fits.get(skipped.id), 40 + 10 + 16)

      yield* feeds.open(marek.id)
      yield* feeds.skip(marek.id, [skipped.id])
      yield* TestClock.adjust("25 hours")
      for (const { id } of [close, far, skipped]) yield* feeds.wasHere(id)
      const last = (yield* feeds.explain(marek.id)).at(-1)
      assert.deepInclude(last, { id: skipped.id, wasSkipped: true, why: "best" })
    }).pipe(Effect.scoped),
  )
})
