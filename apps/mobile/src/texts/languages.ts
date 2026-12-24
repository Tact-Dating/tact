import type { Language } from "@tact/api"
import { de } from "./de.ts"
import { en, type Texts } from "./en.ts"
import { es } from "./es.ts"
import { pl } from "./pl.ts"
import { ru } from "./ru.ts"
import { uk } from "./uk.ts"

export type { Texts }

/** Each language in its own words, so people find theirs in any of the others. */
export const languageNames: Record<Language, string> = {
  pl: "Polski",
  en: "English",
  uk: "Українська",
  ru: "Русский",
  de: "Deutsch",
  es: "Español",
}

export const textsOf: Record<Language, Texts> = { pl, en, uk, ru, de, es }

const isLanguage = (code: string | null): code is Language => code !== null && code in textsOf

/** The first of the phone's languages that we have, or English. */
export const pickLanguage = (phoneLanguages: ReadonlyArray<string | null>): Language =>
  phoneLanguages.find(isLanguage) ?? "en"
