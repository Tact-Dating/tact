import licenses from "./licenses.json"

/** One for each name, from A to Z. Many of them share a text. */
export const allLicenses = licenses
  .flatMap(({ names, text }) => names.map((name) => ({ name, text })))
  .sort((a, b) => a.name.localeCompare(b.name, "en"))
