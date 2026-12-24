import { Cause } from "effect"
import { AsyncResult } from "effect/reactivity"
import { assert, it } from "vitest"
import { type Change, withChanges } from "../src/withChanges.ts"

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
