import { CLIP_SECONDS, LoudnessBars } from "@tact/api"
import { Schema } from "effect"
import { describe, expect, it } from "vitest"
import { BARS, barsOf, longest, loudnessOf, pullOf } from "../src/chat/recording.ts"

describe("recording in a chat", () => {
  it("is cancelled by sliding left and goes on alone after sliding up", () => {
    expect(pullOf(-20, -20)).toBeNull()
    expect(pullOf(-100, -10)).toBe("cancel")
    expect(pullOf(-10, -80)).toBe("free")
    expect(pullOf(-100, -80)).toBe("cancel")
    // Away from the text there is nothing to do.
    expect(pullOf(100, 100)).toBeNull()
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
})
