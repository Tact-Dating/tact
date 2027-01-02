import { Language, speechFileOf } from "@tact/api"
import { Schema } from "effect"
import { requireOptionalNativeModule } from "expo"
import { notice } from "../errors/notice.ts"
import { listen } from "./listen.ts"
import { oneByOne } from "./oncePer.ts"
import { forgetSpeechFiles, loadFinder, speechFile } from "./packs.ts"
import { bestHeard, type Phrase, type Piece, phrasesOf } from "./phrases.ts"

/** Our own small native part, in modules/speech. */
const TactSpeech = requireOptionalNativeModule<{
  /** With Apple's recognizer, so only iPhones have it. Null when it doesn't know the language. */
  writeDown?: (source: string, language: string) => Promise<ReadonlyArray<Piece> | null>
  unpack: (from: string, to: string) => Promise<void>
  findLanguage: (
    source: string,
    finder: string,
    voices: string,
    languages: ReadonlyArray<string>,
  ) => Promise<string | null>
  writeDownWith: (source: string, pack: string, voices: string, language: string) => Promise<string>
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
 * With Apple's recognizer, which only iPhones with iOS 26 have. Tries all of the languages, because
 * nobody said which one it is. Never throws.
 */
const writeAlone = async (
  uri: string,
  languages: ReadonlyArray<Language>,
): Promise<ReadonlyArray<Phrase>> => {
  const write = TactSpeech?.writeDown
  if (write === undefined) return []
  const heard: ReadonlyArray<Piece>[] = []
  // One after the other, because the phone may have to load each language first.
  for (const language of languages) {
    try {
      heard.push((await write(uri, locales[language])) ?? [])
    } catch (error) {
      notice("The words were not written down", error)
    }
  }
  return phrasesOf(bestHeard(heard))
}

/** Each needs about 120 MB of memory for a moment, so there is never more than one. */
const next = oneByOne()

const isLanguage = Schema.is(Language)

/** What the native part says when a file of ours is broken. */
const isBroken = (error: unknown) =>
  error instanceof Error && "code" in error && error.code === "ERR_SPEECH_FILE_NOT_READ"

/**
 * Writes down what is said in a sound or video file. Finds out which of the languages it is, and
 * loads what it needs for that from our server the first time, about 32 MB. The sound stays on the
 * phone. Empty when nobody speaks or the phone can't do it. Never throws.
 */
export const writeDown = async (
  uri: string,
  spoken: ReadonlyArray<Language>,
  token: string,
): Promise<ReadonlyArray<Phrase>> => {
  if (TactSpeech === null) return []
  const { unpack, findLanguage, writeDownWith } = TactSpeech
  const orForget = async <A>(work: Promise<A>) => {
    try {
      return await work
    } catch (error) {
      if (isBroken(error)) forgetSpeechFiles()
      throw error
    }
  }
  return listen(
    {
      findLanguage: async (languages) => {
        const { finder, voices } = await loadFinder(token, unpack)
        const found = await next(() => orForget(findLanguage(uri, finder, voices, languages)))
        return isLanguage(found) ? found : null
      },
      writeWith: async (pack, language) => {
        const { voices } = await loadFinder(token, unpack)
        const file = await speechFile(speechFileOf(pack), token, unpack)
        return next(() => orForget(writeDownWith(uri, file, voices, language)))
      },
      writeAlone: (languages) => writeAlone(uri, languages),
    },
    spoken,
  )
}
