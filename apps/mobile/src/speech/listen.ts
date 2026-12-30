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
 * The languages that someone probably speaks: the one of the app, and those on their profile. Only
 * to help in close calls, because many people don't list all of them.
 */
export const likelyFor = (
  own: Language,
  onProfile: ReadonlyArray<string>,
): ReadonlyArray<Language> =>
  Language.literals.filter((each) => each === own || onProfile.includes(each))

/** What the phone can do. */
export interface Ears {
  /** Null when nobody speaks, or it's clearly none of our languages. */
  readonly findLanguage: () => Promise<Language | null>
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
export const listen = async (ears: Ears, own: Language): Promise<ReadonlyArray<Phrase> | null> => {
  let language: Language | null = own
  try {
    language = await ears.findLanguage()
    if (language === null) {
      console.info("No speech in a language of ours")
      return []
    }
    const pack = SPEECH_PACK_OF[language]
    if (pack !== undefined) {
      return phrasesOf(piecesOf(JSON.parse(await ears.writeWith(pack, language))))
    }
  } catch (error) {
    console.warn("TinyASR could not write it down", error)
  }
  return ears.writeAlone(language ?? own)
}
