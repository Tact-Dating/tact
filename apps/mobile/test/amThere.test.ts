import { metersBetween } from "@tact/api"
import type { LocationObject, LocationPermissionResponse } from "expo-location"
import { describe, expect, it } from "vitest"
import { amThere, isClose, isExact } from "../src/dates/amThere.ts"
import { asPlace } from "../src/places/pickedPlace.ts"

const cafe = { latitude: 52.2497, longitude: 21.0222 }
/** So many meters north of it. */
const phone = (meters: number, accuracy: number | null, mocked?: boolean) =>
  ({
    coords: { ...cafe, latitude: cafe.latitude + meters / 111_195, accuracy },
    timestamp: 0,
    ...(mocked !== undefined && { mocked }),
  }) as LocationObject

describe("I'm here", () => {
  it("knows how far two points are from each other", () => {
    expect(metersBetween(cafe, phone(500, 5).coords)).toBeCloseTo(500, 0)
    // From the Palace of Culture to the castle.
    const castle = { latitude: 52.248, longitude: 21.0153 }
    const way = metersBetween({ latitude: 52.2319, longitude: 21.0067 }, castle)
    expect(way).toBeGreaterThan(1800)
    expect(way).toBeLessThan(1950)
  })

  it("counts at the place, and a little around it", () => {
    expect(amThere(cafe, phone(20, 10))).toBe("here")
    expect(amThere(cafe, phone(170, 30))).toBe("here")
    expect(amThere(cafe, phone(200, 10))).toBe("far")
    expect(amThere(cafe, phone(5000, 30))).toBe("far")
  })

  it("doesn't count when the phone only guesses, or another app says where it is", () => {
    expect(amThere(cafe, phone(20, 1500))).toBe("notSure")
    expect(amThere(cafe, phone(900, 1500))).toBe("notSure")
    expect(amThere(cafe, phone(20, null))).toBe("notSure")
    expect(amThere(cafe, phone(0, 5, true))).toBe("notSure")
    expect(amThere(cafe, phone(0, 5, false))).toBe("here")
  })

  it("looks closely once they are, or could be, almost there", () => {
    expect(isClose(cafe, phone(5000, 100))).toBe(false)
    expect(isClose(cafe, phone(1900, 100))).toBe(true)
    expect(isClose(cafe, phone(5000, 4000))).toBe(true)
    expect(isClose(cafe, phone(5000, null))).toBe(true)
  })

  it("needs the exact place", () => {
    const may = (more: object) => ({ granted: true, ...more }) as LocationPermissionResponse
    expect(isExact(may({ ios: { accuracy: "full" } }))).toBe(true)
    expect(isExact(may({ ios: { accuracy: "reduced" } }))).toBe(false)
    expect(isExact(may({ android: { accuracy: "coarse" } }))).toBe(false)
    expect(isExact(may({ granted: false }))).toBe(false)
  })
})

it("cuts long names of places so that the server takes them", () => {
  expect(asPlace(`${"a".repeat(79)} b`)).toBe("a".repeat(79))
})
