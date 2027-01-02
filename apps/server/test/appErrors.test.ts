import { assert, describe, it } from "@effect/vitest"
import type { AppError } from "@tact/api"
import { Clock, Effect } from "effect"
import { TestClock } from "effect/testing"
import { APP_ERRORS_A_DAY } from "../src/errors/AppErrors.ts"
import { startAccounts } from "./startAccounts.ts"

const error: AppError = {
  what: "The camera failed",
  kind: "TypeError",
  code: null,
  message: null,
  frames: ["save 1:2"],
  screen: "chat/[id]",
  version: "0.1.0",
  build: "abc1234",
  platform: "ios",
  system: "27.2",
}

describe("errors from apps", () => {
  it.effect("are counted together, with the newest screen", () =>
    Effect.gen(function* () {
      const { appErrors } = yield* startAccounts()
      yield* appErrors.add([error, { ...error, what: "Filming failed" }])
      yield* TestClock.adjust("2 days")
      yield* appErrors.add([{ ...error, screen: "settings", system: "27.3" }])
      const [first, second, ...others] = yield* appErrors.all
      assert.lengthOf(others, 0)
      const DAY = 24 * 60 * 60 * 1000
      const last = Math.floor((yield* Clock.currentTimeMillis) / DAY) * DAY
      const before = last - 2 * DAY
      assert.deepInclude(first, { times: 2, first: before, last })
      assert.deepStrictEqual(first?.error, { ...error, screen: "settings", system: "27.3" })
      assert.deepInclude(second, { times: 1, first: before, last: before })
    }).pipe(Effect.scoped),
  )

  it.effect("go after 90 days", () =>
    Effect.gen(function* () {
      const { appErrors, count } = yield* startAccounts()
      yield* appErrors.add([error])
      yield* TestClock.adjust("89 days")
      yield* appErrors.cleanUp
      assert.strictEqual(yield* count("app_errors"), 1)
      yield* TestClock.adjust("1 day")
      yield* appErrors.cleanUp
      assert.strictEqual(yield* count("app_errors"), 0)
      assert.strictEqual(yield* count("app_error_days"), 0)
    }).pipe(Effect.scoped),
  )

  it.effect("can't fill up the database", () =>
    Effect.gen(function* () {
      const { appErrors, sql } = yield* startAccounts()
      yield* appErrors.add([error])
      yield* sql`UPDATE app_error_days SET errors = ${APP_ERRORS_A_DAY}`
      yield* appErrors.add([{ ...error, kind: "RangeError" }])
      assert.lengthOf(yield* appErrors.all, 1)
      yield* TestClock.adjust("1 day")
      yield* appErrors.add([{ ...error, kind: "RangeError" }])
      assert.lengthOf(yield* appErrors.all, 2)
    }).pipe(Effect.scoped),
  )
})
