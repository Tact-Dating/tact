import { afterEach, assert, beforeEach, describe, it, vi } from "vitest"
import { makeShine, SHINES_FOR } from "../src/ui/shine.ts"

/** A phone that remembers every brightness it had. */
const phoneAt = (own: number) => {
  const levels = [own]
  const put = async (level: number) => {
    levels.push(level)
  }
  const now = () => levels.at(-1)
  const shine = makeShine({ read: async () => now() ?? 0, set: put, restore: put })
  return { shine, levels, now, put }
}
const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms)

describe("the light of the screen", () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  it("rises and falls in small steps, back to what the person had", async () => {
    const { shine, levels, now } = phoneAt(0.3)
    const done = shine.need()
    await pass(SHINES_FOR + 100)
    assert.strictEqual(now(), 1)
    done()
    await pass(SHINES_FOR + 100)
    assert.strictEqual(now(), 0.3)
    for (const [at, level] of levels.entries()) {
      assert.isBelow(Math.abs(level - (levels[at - 1] ?? level)), 0.12)
    }
  })

  it("turns round midway and still knows what the person had", async () => {
    const { shine, now } = phoneAt(0.2)
    shine.need()()
    await pass(1000)
    assert.strictEqual(now(), 0.2)
    const first = shine.need()
    await pass(200)
    first()
    await pass(100)
    const second = shine.need()
    await pass(1000)
    assert.strictEqual(now(), 1)
    second()
    await pass(1000)
    assert.strictEqual(now(), 0.2)
  })

  it("gives it back at once when the app is left, also midway", async () => {
    for (const after of [0, 200, 1000]) {
      const { shine, now } = phoneAt(0.4)
      shine.need()
      await pass(after)
      shine.leave()
      await pass(0)
      assert.strictEqual(now(), 0.4)
      await pass(1000)
      assert.strictEqual(now(), 0.4)
    }
  })

  it("is bright again after a call, and knows a brightness changed meanwhile", async () => {
    const { shine, now, put } = phoneAt(0.4)
    const done = shine.need()
    await pass(1000)
    shine.leave()
    await put(0.6)
    shine.comeBack()
    await pass(1000)
    assert.strictEqual(now(), 1)
    done()
    await pass(1000)
    assert.strictEqual(now(), 0.6)
  })

  it("stays dark when the screen was closed while the app was away", async () => {
    const { shine, now } = phoneAt(0.4)
    const done = shine.need()
    await pass(1000)
    shine.leave()
    done()
    shine.comeBack()
    await pass(1000)
    assert.strictEqual(now(), 0.4)
  })
})
