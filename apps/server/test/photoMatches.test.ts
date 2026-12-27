import { assert, describe, it } from "@effect/vitest"
import { COMPARING_CONSENT, PhotoId } from "@tact/api"
import { Clock, Effect } from "effect"
import { TestClock } from "effect/testing"
import { phoneOf, startAccounts } from "./startAccounts.ts"
import { startFeed } from "./startFeed.ts"
import { testJpeg } from "./testJpeg.ts"

const consent = { version: COMPARING_CONSENT.version, language: "en" } as const

const start = Effect.gen(function* () {
  const all = yield* startFeed
  const ania = yield* all.join("woman", ["man"])
  const [first] = yield* all.photos.listFor(ania.id, "owner")
  if (first === undefined) return yield* Effect.die("Ania has no photo")
  const second = yield* all.photos.add(ania.id, PhotoId.make(crypto.randomUUID()), testJpeg())
  /** What others see. */
  const seen = Effect.map(
    all.feeds.among(all.marek.id, [ania.id]),
    ([person]) => person?.matchingPhotos,
  )
  return { ...all, ania, first, second, seen }
})

describe("photos that match the face check", () => {
  it.effect("count only after the consent, and only the own ones", () =>
    Effect.gen(function* () {
      const { ania, marek, first, second, photoMatches, profiles, seen } = yield* start
      yield* photoMatches.add(ania.id, [first.id], null)
      assert.deepStrictEqual((yield* profiles.mine(ania.id)).matches, {
        agreed: false,
        photos: [],
        at: null,
      })

      yield* photoMatches.agree(ania.id, consent)
      yield* photoMatches.agree(marek.id, consent)
      yield* photoMatches.add(marek.id, [first.id], null)
      assert.strictEqual(yield* seen, 0)

      yield* photoMatches.add(ania.id, [first.id], null)
      const at = yield* Clock.currentTimeMillis
      yield* TestClock.adjust("1 hour")
      assert.deepStrictEqual((yield* profiles.mine(ania.id)).matches, {
        agreed: true,
        photos: [first.id],
        at,
      })
      yield* photoMatches.add(ania.id, [second.id], "AppAttest")
      assert.strictEqual(yield* seen, 2)
    }).pipe(Effect.scoped),
  )

  it.effect("lose the match with the photo, and all when someone stops", () =>
    Effect.gen(function* () {
      const { ania, first, second, photoMatches, photos, seen, sql } = yield* start
      yield* photoMatches.agree(ania.id, consent)
      yield* photoMatches.add(ania.id, [first.id, second.id], null)
      yield* photos.remove(ania.id, first.id)
      assert.strictEqual(yield* seen, 1)

      yield* photoMatches.stop(ania.id)
      assert.strictEqual(yield* seen, 0)
      assert.lengthOf(yield* photos.listFor(ania.id, "owner"), 1)
      const now = yield* Clock.currentTimeMillis
      assert.deepStrictEqual(
        yield* sql`SELECT version, language, given_at, withdrawn_at FROM consents
          WHERE user_id = ${ania.id} AND about = 'comparing'`,
        [{ ...consent, given_at: now, withdrawn_at: now }],
      )
      // What a phone was still sending comes too late.
      yield* photoMatches.add(ania.id, [second.id], null)
      assert.strictEqual(yield* seen, 0)
    }).pipe(Effect.scoped),
  )

  it.effect("say nothing about photos that others don't see", () =>
    Effect.gen(function* () {
      const { ania, first, second, photoMatches, photos, feeds, seen } = yield* start
      yield* photoMatches.agree(ania.id, consent)
      yield* photoMatches.add(ania.id, [first.id, second.id], null)
      yield* photos.decide(first.id, "refused")
      assert.strictEqual(yield* seen, 1)
      yield* feeds.setSeenBy(ania.id, "withoutPhotos")
      assert.strictEqual(yield* seen, 0)
    }).pipe(Effect.scoped),
  )

  it.effect("are not shown to moderators, who also copy files to reports", () =>
    Effect.gen(function* () {
      const { ania, first, photoMatches, photos } = yield* start
      yield* photoMatches.agree(ania.id, consent)
      yield* photoMatches.add(ania.id, [first.id], null)
      assert.notInclude(JSON.stringify(yield* photos.filesOf(ania.id)), "match")
    }).pipe(Effect.scoped),
  )

  it.effect("don't exist on a server where this is off", () =>
    Effect.gen(function* () {
      const { photoMatches, count, signInWith, phoneProof } = yield* startAccounts(
        undefined,
        false,
        undefined,
        false,
        false,
      )
      const { userId } = yield* signInWith(yield* phoneProof(phoneOf(1)))
      yield* photoMatches.agree(userId, consent)
      assert.isNull(yield* photoMatches.mine(userId))
      // Only the terms.
      assert.strictEqual(yield* count("consents"), 1)
    }).pipe(Effect.scoped),
  )
})
