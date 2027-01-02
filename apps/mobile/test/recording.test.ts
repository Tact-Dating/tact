import { CLIP_SECONDS, LoudnessBars } from "@tact/api"
import { Schema } from "effect"
import { describe, expect, it } from "vitest"
import { BARS, barsOf, longest, loudNow, loudnessOf, slideOf } from "../src/chat/recording.ts"

describe("recording in a chat", () => {
  it("is cancelled by sliding left and goes on alone after sliding up", () => {
    expect(slideOf(-60, -10, null)).toEqual({ way: "left", x: -60, y: 0, asks: null })
    expect(slideOf(-100, -10, "left").asks).toBe("cancel")
    expect(slideOf(-10, -60, null)).toEqual({ way: "up", x: 0, y: -60, asks: null })
    expect(slideOf(-10, -80, "up").asks).toBe("free")
    // Away from the text there is nothing to do.
    expect(slideOf(100, 100, null)).toEqual({ way: null, x: 0, y: 0, asks: null })
  })

  it("keeps the button on its way until the finger clearly goes the other one", () => {
    expect(slideOf(-40, -50, "left")).toEqual({ way: "left", x: -40, y: 0, asks: null })
    expect(slideOf(-30, -75, "left")).toEqual({ way: "up", x: 0, y: -75, asks: "free" })
    expect(slideOf(-50, -40, "up")).toEqual({ way: "up", x: 0, y: -40, asks: null })
    expect(slideOf(-95, -40, "up")).toEqual({ way: "left", x: -95, y: 0, asks: "cancel" })
    expect(slideOf(-3, -5, "up").way).toBeNull()
  })

  it("turns loudness into bars that the server takes", () => {
    expect(loudnessOf(-160)).toBe(0)
    expect(loudnessOf(0)).toBe(1)
    const bars = barsOf(Array.from({ length: 300 }, (_, at) => at / 299))
    expect(bars).toHaveLength(BARS)
    expect(bars.at(-1)).toBe("9")
    expect([...bars].sort().join("")).toBe(bars)
    expect(Schema.is(LoudnessBars)(bars)).toBe(true)
  })

  it("shows bars for the shortest one, and for someone quiet", () => {
    expect(barsOf([])).toBe("")
    expect(barsOf([0.5, 1])).toHaveLength(BARS)
    expect(barsOf([0.3, 0.1])).toMatch(/^9+3+$/)
    expect(barsOf([0, 0.01])).toMatch(/^0+$/)
  })

  it("stops a little before the server would refuse it", () => {
    expect(longest("voice")).toBeLessThan(CLIP_SECONDS.voice.max)
    expect(longest("circle")).toBeLessThan(CLIP_SECONDS.circle.max)
  })

  it("pulses with the last two levels", () => {
    expect(loudNow([])).toBe(0)
    expect(loudNow([0.4])).toBe(0.2)
    expect(loudNow([1, 0.25, 0.75])).toBe(0.5)
  })
})
