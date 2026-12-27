import { describe, expect, it } from "vitest"
import { isOnRing, makeRoom, partAt, slideTo } from "../src/chat/circle.ts"

describe("a round video that plays", () => {
  it("goes round from the top with the clock", () => {
    expect(partAt(100, 0, 200)).toBe(0)
    expect(partAt(200, 100, 200)).toBeCloseTo(0.25)
    expect(partAt(100, 200, 200)).toBeCloseTo(0.5)
    expect(partAt(0, 100, 200)).toBeCloseTo(0.75)
  })

  it("is slid along at its edge, and paused in the middle", () => {
    expect(isOnRing(195, 100, 200)).toBe(true)
    expect(isOnRing(100, 100, 200)).toBe(false)
    expect(isOnRing(100, 60, 200)).toBe(false)
  })

  it("doesn't jump from the end to the start under a finger", () => {
    expect(slideTo(0.4, 0.5)).toBeCloseTo(0.5)
    expect(slideTo(0.98, 0.03)).toBe(1)
    expect(slideTo(0.02, 0.97)).toBe(0)
  })

  it("moves the messages only when it wouldn't fit", () => {
    const list = { top: 100, bottom: 700 }
    expect(makeRoom({ top: 400, bottom: 600 }, 340, list)).toBe(0)
    // Close to the top it comes down.
    expect(makeRoom({ top: 120, bottom: 320 }, 340, list)).toBe(132)
    // Cut off at the bottom it goes up.
    expect(makeRoom({ top: 550, bottom: 750 }, 340, list)).toBe(-62)
    // With little room, its top wins.
    expect(makeRoom({ top: 550, bottom: 750 }, 340, { top: 380, bottom: 700 })).toBe(-18)
  })
})
