import { assert, it } from "@effect/vitest"
import { Effect, Exit } from "effect"
import { MORE, runAll } from "../src/runAll.ts"

it.effect("runs every job, one by one or several at once, and tells all that failed", () =>
  Effect.gen(function* () {
    for (const options of [undefined, { concurrency: 5, discard: true }]) {
      yield* runAll<never, never>([], options)
      const done: Array<number> = []
      const work = (n: number) => Effect.sync(() => void done.push(n))
      assert.isUndefined(yield* runAll([work(1), work(2)], options))
      assert.strictEqual(yield* runAll([Effect.void, Effect.succeed(MORE)], options), MORE)
      const failed = yield* Effect.exit(
        runAll<never, never>([Effect.die("first"), work(3), Effect.die("last")], options),
      )
      assert.deepStrictEqual(done, [1, 2, 3])
      assert.isTrue(Exit.isFailure(failed) && failed.cause.reasons.length === 2)
    }
  }),
)
