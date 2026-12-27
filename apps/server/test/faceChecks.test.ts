import { assert, describe, it } from "@effect/vitest"
import { MOVES_IN_A_CHECK } from "@tact/api"
import { Duration, Effect } from "effect"
import { TestClock } from "effect/testing"
import { CODE_WORKS_FOR, pickMoves } from "../src/accounts/FaceChecks.ts"
import { phoneOf, startAccounts } from "./startAccounts.ts"

const start = Effect.gen(function* () {
  const started = yield* startAccounts()
  const join = (n: number) =>
    Effect.flatMap(started.phoneProof(phoneOf(n)), (proof) => started.signInWith(proof))
  return { ...started, ania: yield* join(1), marek: yield* join(2) }
})
const passed = (code: string) => ({ _tag: "OnPhone", code }) as const

describe("a face check", () => {
  it("asks for different moves in a different order", () => {
    const seen = new Set<string>()
    for (let n = 0; n < 200; n++) {
      const moves = pickMoves()
      assert.strictEqual(new Set(moves).size, MOVES_IN_A_CHECK)
      seen.add(moves.join())
    }
    assert.isAbove(seen.size, 50)
  })

  it.effect("counts once, for the account and the try that it was begun with", () =>
    Effect.gen(function* () {
      const { accounts, faceChecks, ania, marek, count } = yield* start
      const first = yield* faceChecks.start(ania.me)
      const second = yield* faceChecks.start(ania.me)
      yield* TestClock.adjust("10 seconds")
      for (const [who, result] of [
        [ania, passed(first.code)],
        [marek, passed(second.code)],
        [ania, { _tag: "OnPhone" }],
      ] as const) {
        const refused = yield* Effect.flip(faceChecks.finish(who.me, result))
        assert.strictEqual(refused._tag, "FaceCheckExpired")
      }

      const me = yield* faceChecks.finish(ania.me, passed(second.code))
      assert.strictEqual(me.faceCheck.state, "passed")
      assert.strictEqual(yield* count("face_check_starts"), 0)

      // The answer got lost and the phone asks again.
      yield* TestClock.adjust("10 seconds")
      assert.deepStrictEqual(yield* faceChecks.finish(me, passed(second.code)), me)
      // But an old code is no answer to a moderator.
      const asked = yield* accounts.askForFaceCheck(ania.userId)
      yield* Effect.flip(faceChecks.finish(asked, passed(second.code)))
    }).pipe(Effect.scoped),
  )

  it.effect("can't be over at once, or after an hour", () =>
    Effect.gen(function* () {
      const { faceChecks, ania, cleanUp, count } = yield* start
      const { code } = yield* faceChecks.start(ania.me)
      yield* TestClock.adjust("1 second")
      yield* Effect.flip(faceChecks.finish(ania.me, passed(code)))
      yield* TestClock.adjust("5 seconds")
      yield* cleanUp.run
      assert.strictEqual(yield* count("face_check_starts"), 1)
      yield* TestClock.adjust(Duration.toMillis(CODE_WORKS_FOR))
      yield* Effect.flip(faceChecks.finish(ania.me, passed(code)))
      yield* cleanUp.run
      assert.strictEqual(yield* count("face_check_starts"), 0)
    }).pipe(Effect.scoped),
  )
})
