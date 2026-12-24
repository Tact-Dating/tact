import type { Language } from "@tact/api"
import { requireOptionalNativeModule } from "expo"
import { type Phrase, type Piece, phrasesOf } from "./phrases.ts"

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
