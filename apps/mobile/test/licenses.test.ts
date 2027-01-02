import { expect, it } from "vitest"
import app from "../package.json"
import { allLicenses } from "../src/licenses/allLicenses.ts"

/** Ours, only for building, only in a browser, or only in builds for ourselves. */
const NOT_IN_THE_APP = ["@tact/api", "expo-build-properties", "expo-dev-client"]
const ONLY_IN_A_BROWSER = ["react-dom", "react-native-web"]

it("has the license of everything that the app uses", () => {
  const names = new Set(allLicenses.map(({ name }) => name))
  const missing = Object.keys(app.dependencies).filter(
    (name) => !names.has(name) && ![...NOT_IN_THE_APP, ...ONLY_IN_A_BROWSER].includes(name),
  )
  // `licenses/collect.mjs` says how to add one.
  expect(missing).toEqual([])
  for (const name of ["TinyASR", "MapLibre Native", "Inter", "Newsreader", "Source Serif 4"]) {
    expect(names.has(name), name).toBe(true)
  }
  expect(names.size).toBe(allLicenses.length)
  for (const { name, text } of allLicenses) expect(text.length, name).toBeGreaterThan(100)
})
