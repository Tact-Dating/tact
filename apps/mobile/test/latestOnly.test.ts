import { assert, it } from "@effect/vitest"
import { afterEach, beforeEach, vi } from "vitest"
import { latestOnly } from "../src/profile/latestOnly.ts"

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

const never = () => new Promise<string>(() => undefined)

it("begins again although the first never ends", async () => {
  const only = latestOnly()
  void only(never)
  vi.advanceTimersByTime(5000)
  assert.strictEqual(await only(async () => "second"), "second")
})

it("forgets the older one, also when it fails", async () => {
  const only = latestOnly()
  const slow = Promise.withResolvers<string>()
  const first = only(() => slow.promise)
  vi.advanceTimersByTime(5000)
  const second = only(never)
  slow.reject(new Error("too late"))
  assert.isNull(await first)
  void second
})

it("takes two quick taps as one, but not after the first has ended", async () => {
  const only = latestOnly()
  const slow = Promise.withResolvers<string>()
  const first = only(() => slow.promise)
  assert.isNull(await only(async () => "second"))
  slow.resolve("first")
  assert.strictEqual(await first, "first")
  assert.strictEqual(await only(async () => "third"), "third")
})
