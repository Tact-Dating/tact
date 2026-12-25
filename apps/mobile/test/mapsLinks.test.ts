import { expect, it } from "vitest"
import { anyMaps, appleMaps, googleMaps } from "../src/places/mapsLinks.ts"

const spot = { latitude: 52.1825, longitude: 20.9942 }

it("opens every app at the exact point", () => {
  expect(appleMaps("Café & bar", spot, 27.2)).toBe(
    "https://maps.apple.com/place?coordinate=52.1825,20.9942&name=Caf%C3%A9%20%26%20bar",
  )
  expect(appleMaps("Point cafe", spot, 17.5)).toBe(
    "https://maps.apple.com/?ll=52.1825,20.9942&q=Point%20cafe",
  )
  expect(googleMaps(spot)).toBe("https://www.google.com/maps/search/?api=1&query=52.1825%2C20.9942")
})

it("keeps brackets out of the name for Android", () => {
  expect(anyMaps("Point (cafe)", spot)).toBe("geo:52.1825,20.9942?q=52.1825,20.9942(Point%20cafe)")
})
