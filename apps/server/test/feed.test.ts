import { assert, describe, it } from "@effect/vitest"
import {
  FEED_BEHIND,
  FEED_LOW,
  FEED_STEP,
  type Filters,
  kilometersBetween,
  LIKES_STAY,
  MOST_A_DAY,
  NEW_FOR,
  NEW_ON_TOP,
  PhotoId,
  type SeenBy,
  squareOf,
  type UserId,
} from "@tact/api"
import { Clock, Duration, Effect } from "effect"
import { TestClock } from "effect/testing"
import { bornBetween } from "../src/feed/bornBetween.ts"
import { COUNTS_AFTER } from "../src/profiles/Badges.ts"
import { startFeed } from "./startFeed.ts"
import { testVideo } from "./testVideo.ts"

describe("the feed", () => {
  it("counts ages from birthdays", () => {
    assert.deepStrictEqual(bornBetween("2026-12-24", 25, 30), {
      latest: "2001-12-24",
      earliest: "1995-12-24",
    })
    assert.isNull(bornBetween("2026-12-24", 25, 60).earliest)
  })

  it.effect("shows only people who are ready, active and want to meet each other", () =>
    Effect.gen(function* () {
      const { accounts, join, seenIn, feeds, marek } = yield* startFeed
      const ania = yield* join("woman", ["man", "woman"])
      yield* join("woman", ["woman"])
      yield* join("man", ["man"])
      yield* join("woman", ["man"], { face: false })
      yield* join("woman", ["man"], { photo: false })
      const withdrawn = yield* join("woman", ["man"])
      yield* accounts.withdrawConsent(yield* accounts.look(withdrawn.id))
      const hidden = yield* join("woman", ["man"])
      yield* feeds.setSeenBy(hidden.id, "nobody")

      assert.deepStrictEqual(yield* seenIn(marek.id), [ania.id])
      const [person] = (yield* feeds.open(marek.id)).people
      assert.isTrue(person?.online)
      assert.lengthOf(person?.photos ?? [], 1)
      for (const secret of ["Ania", "1995-04-23", "wantsToMeet"]) {
        assert.notInclude(JSON.stringify(person), secret)
      }

      yield* TestClock.adjust("11 minutes")
      assert.isFalse((yield* feeds.open(marek.id)).people[0]?.online)
      yield* TestClock.adjust("3 days")
      assert.deepStrictEqual(yield* seenIn(marek.id), [])
    }),
  )

  it.effect("goes on until everyone was there, each once a day", () =>
    Effect.gen(function* () {
      const { feeds, seenIn, women, marek } = yield* startFeed
      const all = yield* women(FEED_STEP * 2 + 3)
      const seen: Array<UserId> = []
      const first = yield* seenIn(marek.id)
      assert.lengthOf(new Set(first), FEED_STEP)
      assert.deepStrictEqual(yield* seenIn(marek.id), first)

      // Enough are left, so nobody new comes yet.
      const goPast = (ids: ReadonlyArray<UserId>) => {
        seen.push(...ids)
        return Effect.andThen(TestClock.adjust("1 minute"), feeds.skip(marek.id, ids))
      }
      yield* goPast(first.slice(0, FEED_STEP - FEED_LOW - 1))
      const same = yield* feeds.open(marek.id)
      assert.deepStrictEqual(
        same.people.map(({ id }) => id),
        first,
      )
      assert.deepStrictEqual(same.gonePast, seen)

      for (let step = 0; step < 4; step++) {
        const { people, gonePast } = yield* feeds.open(marek.id)
        assert.isAtMost(gonePast.length, FEED_BEHIND)
        // Those who are still there to go back to are the last ones, in the same order.
        assert.deepStrictEqual(gonePast, seen.slice(-gonePast.length))
        yield* goPast(people.map(({ id }) => id).filter((id) => !gonePast.includes(id)))
      }
      assert.lengthOf(seen, all.length)
      assert.sameMembers(
        seen,
        all.map(({ id }) => id),
      )
      const end = yield* feeds.open(marek.id)
      assert.deepStrictEqual(end.gonePast, seen.slice(-FEED_BEHIND))
      assert.lengthOf(end.people, FEED_BEHIND)

      yield* TestClock.adjust("1 day")
      for (const { id } of all) yield* feeds.wasHere(id)
      const again = yield* feeds.open(marek.id)
      assert.lengthOf(again.people, FEED_STEP)
      assert.deepStrictEqual(again.gonePast, [])
    }),
  )

  it.effect("stops for the day after enough people, and says when others come", () =>
    Effect.gen(function* () {
      const { feeds, marek, seenIn, women } = yield* startFeed
      const all = yield* women(MOST_A_DAY + 2)
      const start = yield* Clock.currentTimeMillis
      const seen = new Set<UserId>()
      const goPast = Effect.gen(function* () {
        const { people, moreAt } = yield* feeds.open(marek.id)
        const next = people.map(({ id }) => id).filter((id) => !seen.has(id))
        for (const id of next) seen.add(id)
        yield* TestClock.adjust("1 minute")
        yield* feeds.skip(marek.id, next)
        return moreAt
      })
      for (let step = 1; step < MOST_A_DAY / FEED_STEP; step++) assert.isNull(yield* goPast)
      const day = Duration.toMillis(Duration.days(1))
      assert.strictEqual(yield* goPast, start + day)
      assert.strictEqual(seen.size, MOST_A_DAY)
      assert.strictEqual(yield* goPast, start + day)
      assert.strictEqual(seen.size, MOST_A_DAY)

      // The first ten are a day old now, so there is room again.
      yield* TestClock.setTime(start + day)
      for (const { id } of all) yield* feeds.wasHere(id)
      const next = yield* seenIn(marek.id)
      assert.lengthOf(
        next.filter((id) => !seen.has(id)),
        2,
      )
    }),
  )

  it.effect(
    "never has more people for other filters, and then they choose among the same ones",
    () =>
      Effect.gen(function* () {
        const { feeds, join, marek, women } = yield* startFeed
        yield* women(MOST_A_DAY)
        const men = yield* Effect.forEach(Array.from({ length: FEED_STEP }), () =>
          join("man", ["man"]),
        )
        const seen = new Set<UserId>()
        const open = Effect.gen(function* () {
          const { people, gonePast, moreAt } = yield* feeds.open(marek.id)
          for (const { id } of people) seen.add(id)
          return { ids: people.map(({ id }) => id), gonePast, moreAt }
        })
        const filters: Filters = { minAge: 18, maxAge: 60, maxDistance: 50, wantsToMeet: ["woman"] }
        const lookFor = (over: Partial<Filters>) =>
          feeds.setFilters(marek.id, { ...filters, ...over })

        // He goes past nobody, only changes the filters again and again.
        yield* lookFor({ wantsToMeet: ["man"] })
        const { ids: first } = yield* open
        assert.sameMembers(
          first,
          men.map(({ id }) => id),
        )
        for (let step = 1; step < MOST_A_DAY / FEED_STEP; step++) {
          yield* lookFor({ wantsToMeet: ["woman"] })
          const { ids } = yield* open
          yield* TestClock.adjust("1 minute")
          yield* feeds.skip(marek.id, ids)
        }
        yield* open
        assert.strictEqual(seen.size, MOST_A_DAY)

        // All of today's women are there again, and only they.
        const again = yield* open
        assert.lengthOf(again.ids, MOST_A_DAY - FEED_STEP)
        assert.sameMembers([...again.gonePast], again.ids)
        assert.isNotNull(again.moreAt)
        yield* lookFor({ wantsToMeet: ["man"] })
        assert.sameMembers((yield* open).ids, first)
        yield* lookFor({ wantsToMeet: ["woman", "man"], maxAge: 59 })
        yield* open
        assert.strictEqual(seen.size, MOST_A_DAY)
      }),
  )

  it.effect("brings those who were skipped back last, but never leaves the feed empty", () =>
    Effect.gen(function* () {
      const { feeds, likes, seenIn, women, marek } = yield* startFeed
      const all = yield* women(4)
      const nextDay = Effect.gen(function* () {
        yield* TestClock.adjust("1 day")
        for (const { id } of all) yield* feeds.wasHere(id)
        return yield* seenIn(marek.id)
      })
      const [a, b, c, d] = (yield* seenIn(marek.id)) as [UserId, UserId, UserId, UserId]
      yield* feeds.skip(marek.id, [a])
      yield* TestClock.adjust("1 minute")
      yield* feeds.skip(marek.id, [c])
      // For the rest of the day, they are still there to go back to.
      assert.deepStrictEqual(yield* seenIn(marek.id), [a, b, c, d])
      const next = yield* nextDay
      assert.sameMembers(next.slice(0, 2), [b, d])
      assert.deepStrictEqual(next.slice(2), [a, c])

      // A like brings someone to the top, also after they were skipped.
      const person = all.find(({ id }) => id === c) ?? assert.fail("Nobody")
      yield* seenIn(person.id)
      yield* likes.like(person, marek.id)
      const liked = yield* nextDay
      assert.deepStrictEqual([liked[0], liked[3]], [c, a])
      // But only once, if they are skipped again.
      yield* feeds.skip(marek.id, [c])
      assert.deepStrictEqual((yield* nextDay).slice(2), [a, c])
    }),
  )

  it.effect("doesn't show the same people to everyone, and opens with new joiners", () =>
    Effect.gen(function* () {
      const { feeds, join, likes, seenIn, women } = yield* startFeed
      const all = yield* women(FEED_STEP * 2)
      yield* TestClock.adjust(NEW_FOR)
      const fresh = (yield* women(NEW_ON_TOP + 1)).map(({ id }) => id)
      for (const { id } of all) yield* feeds.wasHere(id)
      const men = yield* Effect.forEach(Array.from({ length: 16 }), () => join("man", ["woman"]))
      const shown = yield* Effect.forEach(men, ({ id }) => seenIn(id))
      // Chance decides, so this is far below what is likely: all 24.
      assert.isAtLeast(new Set(shown.flat()).size, 18)
      for (const people of shown) {
        assert.lengthOf(
          people.slice(0, NEW_ON_TOP).filter((id) => fresh.includes(id)),
          NEW_ON_TOP,
        )
      }
      // Somebody who liked them comes next.
      const [ania] = all
      if (ania === undefined) return assert.fail("Nobody")
      yield* seenIn(ania.id)
      const newMan = yield* join("man", ["woman"])
      yield* TestClock.adjust("1 day")
      yield* seenIn(ania.id)
      yield* likes.like(ania, newMan.id)
      assert.strictEqual((yield* seenIn(newMan.id))[NEW_ON_TOP], ania.id)
    }),
  )

  it.effect("follows the filters, and hides photos until a match", () =>
    Effect.gen(function* () {
      const { feeds, join, seenIn, marek } = yield* startFeed
      const young = yield* join("woman", ["man"], { born: "2005-01-01" })
      const older = yield* join("woman", ["man"], { born: "1950-01-01" })
      const person = yield* join("non-binary", ["man"])
      assert.sameMembers(yield* seenIn(marek.id), [young.id, older.id])
      const filter = (filters: Filters) =>
        Effect.andThen(feeds.setFilters(marek.id, filters), seenIn(marek.id))
      const everyone = ["woman", "non-binary"] as const
      const { id } = older
      assert.deepStrictEqual(
        yield* filter({ minAge: 40, maxAge: 60, maxDistance: 50, wantsToMeet: everyone }),
        [id],
      )
      assert.deepStrictEqual(
        yield* filter({ minAge: 25, maxAge: 59, maxDistance: 50, wantsToMeet: everyone }),
        [person.id],
      )

      yield* feeds.setSeenBy(person.id, "withoutPhotos")
      const [shown] = (yield* feeds.open(marek.id)).people
      assert.deepInclude(shown, { photos: [], hidesPhotos: true })
    }),
  )
})

describe("distance", () => {
  const warsaw = squareOf(52.2297, 21.0122)

  it("is counted between squares, in whole kilometers", () => {
    assert.deepStrictEqual(warsaw, { north: 5222, east: 1400 })
    assert.strictEqual(kilometersBetween(warsaw, warsaw), 1)
    // To Krakow. Both ways are the same.
    const krakow = squareOf(50.0647, 19.945)
    assert.approximately(kilometersBetween(warsaw, krakow), 252, 2)
    assert.strictEqual(kilometersBetween(krakow, warsaw), kilometersBetween(warsaw, krakow))
    assert.deepStrictEqual(squareOf(-0.001, -0.001), { north: -1, east: -1 })
  })

  it.effect("shows and filters by it, and never says where someone is", () =>
    Effect.gen(function* () {
      const { feeds, join, seenIn, marek, sql } = yield* startFeed
      const near = yield* join("woman", ["man"])
      const far = yield* join("woman", ["man"])
      const unknown = yield* join("woman", ["man"])
      yield* feeds.setSquare(near.id, squareOf(52.2297 + 0.05, 21.0122))
      yield* feeds.setSquare(far.id, squareOf(52.2297, 21.0122 + 0.3))
      const distances = Effect.map(feeds.open(marek.id), ({ people }) =>
        Object.fromEntries(people.map(({ id, distance }) => [id, distance])),
      )
      const filter = (maxDistance: number) =>
        feeds.setFilters(marek.id, { minAge: 18, maxAge: 60, maxDistance, wantsToMeet: ["woman"] })

      // Without an own location there is nothing to compare with.
      yield* filter(6)
      assert.deepStrictEqual(yield* distances, {
        [near.id]: null,
        [far.id]: null,
        [unknown.id]: null,
      })
      yield* feeds.setSquare(marek.id, warsaw)
      assert.deepStrictEqual(yield* distances, { [near.id]: 6 })
      yield* filter(19)
      assert.deepStrictEqual(yield* seenIn(marek.id), [near.id])
      yield* filter(20)
      assert.sameMembers(yield* seenIn(marek.id), [near.id, far.id])
      yield* filter(50)
      assert.deepStrictEqual(yield* distances, {
        [near.id]: 6,
        [far.id]: 20,
        [unknown.id]: null,
      })
      const feed = yield* feeds.open(marek.id)
      assert.isTrue(feed.hasLocation)
      // The own one, which the phone sent. Nobody hears where the others are.
      assert.deepStrictEqual(feed.square, warsaw)
      assert.notInclude(JSON.stringify(feed.people), "square")

      yield* feeds.setSquare(marek.id, null)
      assert.isFalse((yield* feeds.open(marek.id)).hasLocation)
      // Forgotten for people who stopped coming.
      yield* TestClock.adjust(LIKES_STAY)
      yield* feeds.cleanUp
      const left = yield* sql`SELECT 1 FROM profiles WHERE square_north IS NOT NULL`
      assert.lengthOf(left, 0)
    }),
  )
})

describe("likes", () => {
  it.effect("a like stays secret, and two of them open one chat", () =>
    Effect.gen(function* () {
      const { likes, opened, seenIn, women, marek, count } = yield* startFeed
      const all = yield* women(FEED_STEP + 2)
      // The last one in the usual order, so that only the like can bring them forward.
      const usual = yield* seenIn(marek.id)
      const ania = all.find(({ id }) => !usual.includes(id)) ?? assert.fail("Everyone fits")
      assert.include(yield* seenIn(ania.id), marek.id)
      assert.isNull(yield* likes.like(ania, marek.id))
      assert.notInclude(yield* seenIn(ania.id), marek.id)

      // Not in the feed, so nothing happens, also after they liked first.
      assert.isNull(yield* likes.like(marek, ania.id))
      yield* TestClock.adjust("1 day")
      yield* seenIn(ania.id)
      const [first] = yield* seenIn(marek.id)
      assert.strictEqual(first, ania.id)

      const both = yield* Effect.all([likes.like(marek, ania.id), likes.like(ania, marek.id)], {
        concurrency: "unbounded",
      })
      assert.lengthOf([...opened], 1)
      assert.strictEqual(both[0]?.id, [...opened.keys()][0])
      assert.deepStrictEqual(both[0]?.peer, { id: ania.id, name: "Ania" })
      assert.notInclude(yield* seenIn(marek.id), ania.id)
      assert.notInclude(yield* seenIn(ania.id), marek.id)
      assert.strictEqual(yield* count("matches"), 1)
    }),
  )

  it.effect("whoever likes someone gets others in their place", () =>
    Effect.gen(function* () {
      const { likes, seenIn, women, marek } = yield* startFeed
      yield* women(FEED_STEP + 2)
      for (const id of yield* seenIn(marek.id)) yield* likes.like(marek, id)
      const others = yield* seenIn(marek.id)
      assert.lengthOf(others, 2)
      for (const id of others) yield* likes.like(marek, id)
      assert.deepStrictEqual(yield* seenIn(marek.id), [])
    }),
  )

  it.effect("nobody likes others while hidden or without a photo", () =>
    Effect.gen(function* () {
      const { accounts, feeds, join, likes, seenIn, marek, count } = yield* startFeed
      const ania = yield* join("woman", ["man"])
      yield* seenIn(ania.id)
      yield* seenIn(marek.id)
      const refusal = Effect.map(Effect.flip(likes.like(marek, ania.id)), ({ reason }) => reason)
      const setSeenBy = (seenBy: SeenBy) => feeds.setSeenBy(marek.id, seenBy)
      yield* setSeenBy("nobody")
      assert.strictEqual(yield* refusal, "hidden")
      const bare = yield* join("woman", ["man"], { photo: false })
      const flipped = yield* Effect.flip(likes.like(bare, marek.id))
      assert.strictEqual(flipped.reason, "noPhoto")

      // Someone who hid after liking is not matched.
      yield* setSeenBy("everyone")
      yield* likes.like(marek, ania.id)
      yield* setSeenBy("nobody")
      assert.isNull(yield* likes.like(ania, marek.id))
      yield* setSeenBy("everyone")
      assert.isNotNull(yield* likes.like(ania, marek.id))

      yield* accounts.deleteAccount(marek.id)
      for (const table of ["likes", "matches", "feed"]) assert.strictEqual(yield* count(table), 0)
    }),
  )

  it.effect("forgets likes and matches after a while", () =>
    Effect.gen(function* () {
      const { feeds, join, likes, seenIn, marek, count } = yield* startFeed
      const ania = yield* join("woman", ["man"])
      yield* seenIn(marek.id)
      yield* seenIn(ania.id)
      yield* likes.like(marek, ania.id)
      yield* likes.like(ania, marek.id)
      yield* TestClock.adjust(LIKES_STAY)
      yield* feeds.cleanUp
      for (const table of ["likes", "matches", "feed"]) assert.strictEqual(yield* count(table), 0)
    }),
  )

  it.effect("people with a kept chat don't come back into the feed", () =>
    Effect.gen(function* () {
      const { feeds, join, likes, seenIn, marek, sql } = yield* startFeed
      const ania = yield* join("woman", ["man"])
      yield* seenIn(marek.id)
      yield* seenIn(ania.id)
      yield* likes.like(marek, ania.id)
      const match = yield* likes.like(ania, marek.id)
      const chat = match?.id ?? assert.fail("No match")
      yield* sql`
        INSERT INTO chats (id, person_a, name_a, person_b, name_b, created_at)
        VALUES (${chat}, ${marek.id}, 'Marek', ${ania.id}, 'Ania', 0)`
      yield* TestClock.adjust(LIKES_STAY)
      yield* feeds.cleanUp
      yield* feeds.wasHere(ania.id)
      assert.notInclude(yield* seenIn(marek.id), ania.id)

      yield* sql`DELETE FROM chats`
      yield* feeds.cleanUp
      yield* TestClock.adjust("1 day")
      assert.include(yield* seenIn(marek.id), ania.id)
    }),
  )

  it.effect("a video alone is not a photo", () =>
    Effect.gen(function* () {
      const { join, likes, marek, photos } = yield* startFeed
      const bare = yield* join("woman", ["man"], { photo: false })
      yield* photos.addVideo(bare.id, PhotoId.make(crypto.randomUUID()), "aboutMe", testVideo())
      const refused = yield* Effect.flip(likes.like(bare, marek.id))
      assert.strictEqual(refused.reason, "noPhoto")
    }),
  )
})

describe("badges", () => {
  it.effect("show once three people picked them, some days later", () =>
    Effect.gen(function* () {
      const { badges, feeds, profiles, women, marek, join, seenIn } = yield* startFeed
      const ola = yield* join("woman", ["man"])
      const [a, b, c] = (yield* Effect.forEach([1, 2, 3], () => join("man", ["man"]))).map(
        ({ id }) => id,
      ) as [UserId, UserId, UserId]
      yield* women(1)
      const shown = Effect.map(
        feeds.open(marek.id),
        ({ people }) => people.find(({ id }) => id === ola.id)?.badges,
      )
      yield* badges.pick(a, ola.id, ["funny", "kind"])
      yield* badges.pick(a, ola.id, ["funny"])
      yield* badges.pick(b, ola.id, ["funny", "kind"])
      yield* TestClock.adjust("2 days")
      yield* badges.pick(c, ola.id, ["funny"])
      assert.deepStrictEqual(yield* shown, [])
      yield* TestClock.adjust("23 hours")
      yield* feeds.wasHere(ola.id)
      assert.deepStrictEqual(yield* shown, [])
      // Every pick counts by now, whatever wait it got.
      yield* TestClock.adjust(COUNTS_AFTER.max)
      yield* feeds.wasHere(ola.id)
      assert.include(yield* seenIn(marek.id), ola.id)
      assert.deepStrictEqual(yield* shown, ["funny"])

      yield* profiles.save(ola.id, { hiddenBadges: ["funny"] })
      assert.deepStrictEqual(yield* shown, [])
      const mine = yield* profiles.mine(ola.id)
      assert.deepStrictEqual(mine.badges, ["funny"])
      assert.deepStrictEqual(mine.details.hiddenBadges, ["funny"])
      const people = JSON.stringify((yield* feeds.open(marek.id)).people)
      assert.notInclude(people, "hiddenBadges")
    }),
  )

  it.effect("stay when someone who picked them leaves, and go with whoever has them", () =>
    Effect.gen(function* () {
      const { accounts, badges, count, join, marek, sql } = yield* startFeed
      const givers = yield* Effect.forEach([1, 2, 3], () => join("woman", ["man"]))
      for (const { id } of givers) yield* badges.pick(id, marek.id, ["smart"])
      yield* TestClock.adjust("5 days")
      for (const { id } of givers) yield* accounts.deleteAccount(id)
      assert.deepStrictEqual((yield* badges.earnedBy([marek.id])).get(marek.id), ["smart"])
      assert.deepStrictEqual(yield* sql`SELECT giver_id FROM badge_picks`, [
        { giver_id: null },
        { giver_id: null },
        { giver_id: null },
      ])
      yield* badges.pick(givers[0]?.id as UserId, marek.id, ["kind"])
      assert.strictEqual(yield* count("badge_picks"), 3)
      yield* accounts.deleteAccount(marek.id)
      assert.strictEqual(yield* count("badge_picks"), 0)
    }),
  )
})
