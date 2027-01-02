import { Language, SPEECH_PACK_OF, type SpeechPack } from "@tact/api"
import { type Phrase, type Piece, phrasesOf } from "./phrases.ts"

/** What TinyASR gives back for each word. */
interface Word {
  readonly text: string
  readonly start: number
  readonly end: number
}

const piecesOf = (words: ReadonlyArray<Word>): ReadonlyArray<Piece> =>
  words.map(({ text, start, end }) => ({ text: ` ${text}`, from: start, to: end }))

/**
 * The languages to listen for: those on someone's profile that we can write down. Without any, the
 * one of the app.
 */
export const spokenBy = (
  own: Language,
  onProfile: ReadonlyArray<string>,
): ReadonlyArray<Language> => {
  const theirs = Language.literals.filter((each) => onProfile.includes(each))
  return theirs.length === 0 ? [own] : theirs
}

/** What the phone can do. */
export interface Ears {
  /** Null when nobody speaks, or it's clearly none of these languages. */
  readonly findLanguage: (languages: ReadonlyArray<Language>) => Promise<Language | null>
  /** With TinyASR, as JSON. */
  readonly writeWith: (pack: SpeechPack, language: Language) => Promise<string>
  /** With what the phone itself brings, in the one of these languages that fits. Often nothing. */
  readonly writeAlone: (languages: ReadonlyArray<Language>) => Promise<ReadonlyArray<Phrase>>
}

/**
 * Writes down a recording in the language that is spoken in it, with TinyASR on every phone. Only
 * without a connection, before its files are there, the phone does it alone, if it can.
 */
export const listen = async (
  ears: Ears,
  spoken: ReadonlyArray<Language>,
): Promise<ReadonlyArray<Phrase>> => {
  let languages = spoken
  try {
    const language = await ears.findLanguage(spoken)
    if (language === null) {
      console.warn("No speech in their languages")
      return []
    }
    languages = [language]
    const words = await ears.writeWith(SPEECH_PACK_OF[language], language)
    return phrasesOf(piecesOf(JSON.parse(words)))
  } catch (error) {
    console.warn("TinyASR could not write it down", error)
  }
  return ears.writeAlone(languages)
}
