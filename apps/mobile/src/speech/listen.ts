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
 * The languages that someone may speak: the one of the app, and those on their profile. All that we
 * know while the profile isn't loaded.
 */
export const spokenBy = (
  own: Language,
  onProfile: ReadonlyArray<string> | undefined,
): ReadonlyArray<Language> =>
  Language.literals.filter((each) => each === own || (onProfile?.includes(each) ?? true))

/** What the phone can do. */
export interface Ears {
  /** Null when nobody speaks, or it's clearly none of these languages. */
  readonly findLanguage: (languages: ReadonlyArray<Language>) => Promise<Language | null>
  /** With TinyASR, as JSON. */
  readonly writeWith: (pack: SpeechPack, language: Language) => Promise<string>
  /** With what the phone itself brings. Null when it has nothing for this language. */
  readonly writeAlone: (language: Language) => Promise<ReadonlyArray<Phrase> | null>
}

/**
 * Writes down a recording in the language that is spoken in it. TinyASR does the languages that it
 * is better at than the phone. Without a connection, before its files are there, the phone does
 * them too, if it can. Null when this phone can't do it at all.
 */
export const listen = async (
  ears: Ears,
  own: Language,
  spoken: ReadonlyArray<Language>,
): Promise<ReadonlyArray<Phrase> | null> => {
  if (spoken.every((each) => SPEECH_PACK_OF[each] === undefined)) return ears.writeAlone(own)
  let language: Language | null = own
  try {
    language = await ears.findLanguage(spoken)
    if (language === null) return []
    const pack = SPEECH_PACK_OF[language]
    if (pack !== undefined) {
      return phrasesOf(piecesOf(JSON.parse(await ears.writeWith(pack, language))))
    }
  } catch (error) {
    console.warn("TinyASR could not write it down", error)
  }
  return ears.writeAlone(language ?? own)
}
