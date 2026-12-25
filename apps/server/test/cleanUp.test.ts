import { assert, describe, it } from "@effect/vitest"
import { Clock, Effect, Exit, Ref } from "effect"
import { TestClock } from "effect/testing"
import { startFeed } from "./startFeed.ts"

describe("the hourly clean-up", () => {
  it.effect("forgets sign-ins that have ended, and no others", () =>
    Effect.gen(function* () {
      const { cleanUp, count, join, sql } = yield* startFeed
      yield* sql`UPDATE "session" SET "expiresAt" = ${new Date(
        (yield* Clock.currentTimeMillis) + 60_000,
      ).toISOString()}`
      yield* TestClock.adjust("2 minutes")
      yield* join("woman", ["man"])
      assert.strictEqual(yield* count("session"), 2)
      yield* cleanUp.run
      assert.strictEqual(yield* count("session"), 1)
    }).pipe(Effect.scoped),
  )

  it.effect("does everything else when one job fails, and says that it is late", () =>
    Effect.gen(function* () {
      const { accounts, cleanUp, count, join, marek, picturesDown, sql } = yield* startFeed
      yield* cleanUp.run
      assert.isNull(yield* cleanUp.late)

      const ania = yield* join("woman", ["man"])
      yield* sql`
        INSERT INTO likes (from_id, to_id, liked_at)
        VALUES (${ania.id}, ${marek.id}, ${yield* Clock.currentTimeMillis})`
      yield* accounts.deleteAccount(marek.id)
      assert.isAbove(yield* count("released_logins"), 0)
      // One of the first jobs and one in the middle.
      yield* sql`ALTER TABLE consents RENAME TO away`
      yield* Ref.set(picturesDown, true)
      yield* TestClock.adjust("31 days")
      const failed = yield* Effect.exit(cleanUp.run)
      assert.isTrue(Exit.isFailure(failed) && failed.cause.reasons.length > 1)
      assert.strictEqual(yield* count("released_logins"), 0)
      assert.strictEqual(yield* count("phone_codes"), 0)
      const late = yield* cleanUp.late
      assert.include(late, "Failed: accounts, chatCopies, photos.")

      yield* sql`ALTER TABLE away RENAME TO consents`
      yield* Ref.set(picturesDown, false)
      yield* cleanUp.run
      assert.isNull(yield* cleanUp.late)
      yield* TestClock.adjust("2 hours")
      assert.isNull(yield* cleanUp.late)
      yield* TestClock.adjust("2 hours")
      assert.include(yield* cleanUp.late, "It last began at")
      yield* sql`UPDATE clean_up SET failed = NULL`
      assert.include(yield* cleanUp.late, "didn't get to the end")
    }).pipe(Effect.scoped),
  )
})
