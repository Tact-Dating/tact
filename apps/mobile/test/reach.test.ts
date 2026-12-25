import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { type Look, makeWatch } from "../src/offline/reach.ts"

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

const setUp = (first: Look) => {
  const net = { look: first }
  const seen: Array<string> = []
  const look = vi.fn(async () => net.look)
  const watch = makeWatch(look)
  watch.onChange(() => seen.push(watch.now()))
  watch.onBack((wasGone) => seen.push(wasGone ? "back" : "back unnoticed"))
  return { net, seen, look, watch }
}

it("says nothing about a short gap", async () => {
  const { net, seen, watch } = setUp("noInternet")
  watch.trouble()
  await vi.advanceTimersByTimeAsync(1000)
  net.look = "ok"
  watch.lookAgain()
  await vi.advanceTimersByTimeAsync(5000)
  expect(seen).toEqual(["checking", "back unnoticed", "ok"])
})

it("says after three seconds what is wrong, and notices by itself when it is over", async () => {
  const { net, seen, watch } = setUp("noInternet")
  watch.trouble()
  await vi.advanceTimersByTimeAsync(2900)
  expect(watch.now()).toBe("checking")
  await vi.advanceTimersByTimeAsync(200)
  expect(watch.now()).toBe("noInternet")
  net.look = "down"
  await vi.advanceTimersByTimeAsync(16_000)
  expect(watch.now()).toBe("down")
  net.look = "ok"
  await vi.advanceTimersByTimeAsync(16_000)
  expect(seen).toEqual(["checking", "noInternet", "down", "back", "ok"])
})

it("looks less and less often, and not at all while everything works", async () => {
  const { look, watch } = setUp("noInternet")
  await vi.advanceTimersByTimeAsync(60_000)
  expect(look).not.toHaveBeenCalled()
  watch.trouble()
  await vi.advanceTimersByTimeAsync(600_000)
  expect(look.mock.calls.length).toBeLessThan(50)
  watch.works()
  const before = look.mock.calls.length
  await vi.advanceTimersByTimeAsync(60_000)
  expect(look).toHaveBeenCalledTimes(before)
})
