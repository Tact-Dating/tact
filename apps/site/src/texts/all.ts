import { de } from "./de.ts"
import { en, type Texts } from "./en.ts"
import { es } from "./es.ts"
import { pl } from "./pl.ts"
import { ru } from "./ru.ts"
import { uk } from "./uk.ts"

/** The first one is the page at `/`. Every other has its own folder, like `/en/`. */
export const FIRST = "pl"
export const languages: ReadonlyMap<string, Texts> = new Map([
  ["pl", pl],
  ["en", en],
  ["uk", uk],
  ["ru", ru],
  ["de", de],
  ["es", es],
])
