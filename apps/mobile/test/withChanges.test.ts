import { Cause } from "effect"
import { AsyncResult } from "effect/reactivity"
import { assert, it } from "vitest"
import { isOld } from "../src/isOld.ts"
import { type Change, withAnswer, withChanges } from "../src/withChanges.ts"

const from = (value: string, timestamp: number) => AsyncResult.success(value, { timestamp })
const adding = (letter: string, savedAt: number | null): Change<string> => ({
  apply: (value) => value + letter,
  savedAt,
})
const read = (result: AsyncResult.AsyncResult<string, unknown>) =>
  AsyncResult.isSuccess(result) ? result.value : null

it("shows changes until the server answers with them", () => {
  // Not saved yet, so no answer has it.
  assert.strictEqual(read(withChanges(from("a", 50), [adding("b", null)])), "ab")
  // Saved after the last answer, so that one is still without it.
  assert.strictEqual(read(withChanges(from("a", 50), [adding("b", 60)])), "ab")
  // This answer is newer, so it has the first change but not the second.
  const changes = [adding("b", 60), adding("c", null)]
  assert.strictEqual(read(withChanges(from("ab", 70), changes)), "abc")
})

it("waits for the first answer", () => {
  assert.isTrue(AsyncResult.isInitial(withChanges(AsyncResult.initial(), [adding("b", null)])))
  const failure = AsyncResult.failure<string, string>(Cause.fail("offline"))
  assert.isTrue(AsyncResult.isFailure(withChanges(failure, [adding("b", null)])))
})

it("shows what the server said to a change, until it says something newer", () => {
  const answer = { value: "ab", at: 60 }
  assert.strictEqual(read(withAnswer(from("a", 50), answer)), "ab")
  assert.strictEqual(read(withAnswer(from("abc", 70), answer)), "abc")
  // Another change that is not saved yet comes on top.
  assert.strictEqual(
    read(withChanges(withAnswer(from("a", 50), answer), [adding("c", null)])),
    "abc",
  )
  // It is from someone who has signed out since.
  assert.isTrue(AsyncResult.isInitial(withAnswer(AsyncResult.initial(), answer)))
})

it("asks again only when the last answer is old or was none", () => {
  assert.isFalse(isOld(from("a", 100_000), 130_000))
  assert.isTrue(isOld(from("a", 100_000), 170_000))
  assert.isFalse(isOld(AsyncResult.success("a", { timestamp: 0, waiting: true }), 170_000))
  assert.isFalse(isOld(AsyncResult.initial(true), 170_000))
  assert.isTrue(isOld(AsyncResult.failure(Cause.fail("offline")), 0))
})
