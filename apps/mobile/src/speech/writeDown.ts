import { Language, speechFileOf } from "@tact/api"
import { Schema } from "effect"
import { requireOptionalNativeModule } from "expo"
import { listen } from "./listen.ts"
import { oneByOne } from "./oncePer.ts"
import { forgetSpeechFiles, loadFinder, speechFile } from "./packs.ts"
import { bestHeard, type Phrase, type Piece, phrasesOf } from "./phrases.ts"

/** Our own small native part, in modules/speech. */
const TactSpeech = requireOptionalNativeModule<{
  /** With Apple's recognizer, so only iPhones have it. */
  writeDown?: (source: string, language: string) => Promise<ReadonlyArray<Piece> | null>
  unpack: (from: string, to: string) => Promise<void>
  findLanguage: (
    source: string,
    finder: string,
    voices: string,
    languages: ReadonlyArray<string>,
    likely: ReadonlyArray<string>,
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
 * Writes down what is said in a sound or video file. Nothing leaves the phone.
 * Null when the phone can't do it in this language. Empty when nobody speaks.
 * Slow the first time, because the phone may have to load the language first,
 * and it throws when that fails.
 */
export const writeDown = async (
  uri: string,
  language: Language,
): Promise<ReadonlyArray<Phrase> | null> => {
  const pieces = (await TactSpeech?.writeDown?.(uri, locales[language])) ?? null
  return pieces === null ? null : phrasesOf(pieces)
}

/** Like `writeDown`, for when nobody said which of these languages it is. Never throws. */
export const writeDownAny = async (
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
      console.warn(`The words were not written down in ${language}`, error)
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
 * Writes down a voice message. Finds out which language it is, and loads what it needs for
 * that from our server the first time, about 32 MB. The sound stays on the phone.
 */
export const writeDownVoice = (
  uri: string,
  own: Language,
  likely: ReadonlyArray<Language>,
  token: string,
): Promise<ReadonlyArray<Phrase> | null> => {
  const alone = (language: Language) => writeDown(uri, language)
  if (TactSpeech === null) return alone(own)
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
      findLanguage: async () => {
        const { finder, voices } = await loadFinder(token, unpack)
        const found = await next(() =>
          orForget(findLanguage(uri, finder, voices, Language.literals, likely)),
        )
        return isLanguage(found) ? found : null
      },
      writeWith: async (pack, language) => {
        const { voices } = await loadFinder(token, unpack)
        const file = await speechFile(speechFileOf(pack), token, unpack)
        return next(() => orForget(writeDownWith(uri, file, voices, language)))
      },
      writeAlone: alone,
    },
    own,
  )
}
