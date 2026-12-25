import { describe, expect, it } from "vitest"
import { closesAfter } from "../src/ui/closesAfter.ts"

describe("letting go of a sheet", () => {
  it("closes it when it was pulled far enough", () => {
    expect(closesAfter({ pulled: 170, height: 600, speed: 0 })).toBe(true)
    expect(closesAfter({ pulled: 150, height: 600, speed: 0 })).toBe(false)
  })
  it("needs less for a low sheet", () => {
    expect(closesAfter({ pulled: 80, height: 210, speed: 0 })).toBe(true)
  })
  it("closes it when it was thrown down, and not when it was thrown up", () => {
    expect(closesAfter({ pulled: 40, height: 600, speed: 900 })).toBe(true)
    expect(closesAfter({ pulled: 300, height: 600, speed: -900 })).toBe(false)
  })
  it("ignores a finger that only trembles", () => {
    expect(closesAfter({ pulled: 5, height: 200, speed: 2000 })).toBe(false)
  })
})
