import type { Language } from "@tact/api"
import { requireOptionalNativeModule } from "expo"
import { bestHeard, type Phrase, type Piece, phrasesOf } from "./phrases.ts"

/** Our own small native part, in modules/speech. Only iPhones have it so far. */
const TactSpeech = requireOptionalNativeModule<{
  writeDown: (source: string, language: string) => Promise<ReadonlyArray<Piece> | null>
}>("TactSpeech")

/** With the country, because iPhones know languages only together with one. */
const locales = {
  en: "en-US",
  pl: "pl-PL",
  uk: "uk-UA",
  ru: "ru-RU",
  de: "de-DE",
  es: "es-ES",
} as const satisfies Record<Language, string>

/**
 * Writes down what is said in a sound or video file. Nothing leaves the phone.
 * Null when the phone can't do it in this language. Empty when nobody speaks.
 * Slow the first time, because the phone may have to load the language first,
 * and it throws when that fails.
 */
export const writeDown = async (
  uri: string,
  language: Language,
): Promise<ReadonlyArray<Phrase> | null> => {
  const pieces = (await TactSpeech?.writeDown(uri, locales[language])) ?? null
  return pieces === null ? null : phrasesOf(pieces)
}

/** Like `writeDown`, for when nobody said which of these languages it is. Never throws. */
export const writeDownAny = async (
  uri: string,
  languages: ReadonlyArray<Language>,
): Promise<ReadonlyArray<Phrase>> => {
  if (TactSpeech === null) return []
  const heard: ReadonlyArray<Piece>[] = []
  // One after the other, because the phone may have to load each language first.
  for (const language of languages) {
    try {
      heard.push((await TactSpeech.writeDown(uri, locales[language])) ?? [])
    } catch (error) {
      console.warn(`The words were not written down in ${language}`, error)
    }
  }
  return phrasesOf(bestHeard(heard))
}
