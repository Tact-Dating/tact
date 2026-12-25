/** What the phone heard: a word or a few, with the spaces around them. */
export interface Piece {
  readonly text: string
  /** In seconds. Null when the phone doesn't know. */
  readonly from: number | null
  readonly to: number | null
  /** How sure the phone is, from 0 to 1. Null when it doesn't say. */
  readonly sure?: number | null
}

/** Below this, it's more likely noise or another language than what someone said. */
const SURE = 0.5

/** How sure the phone is of all of it. Long pieces count for more. */
const sureOf = (pieces: ReadonlyArray<Piece>) => {
  const words = pieces.filter(({ text }) => /[\p{L}\p{N}]/u.test(text))
  const all = words.reduce((sum, { text }) => sum + text.length, 0)
  if (all === 0) return 0
  return words.reduce((sum, { text, sure }) => sum + (sure ?? 0) * text.length, 0) / all
}

/**
 * The same sound was heard once in each language someone speaks. This is the one that
 * fits, or nothing when none does, because nobody looks over it before others read it.
 */
export const bestHeard = (heard: ReadonlyArray<ReadonlyArray<Piece>>): ReadonlyArray<Piece> => {
  const best = heard.toSorted((a, b) => sureOf(b) - sureOf(a))[0] ?? []
  return sureOf(best) >= SURE ? best : []
}

/** A few words that belong together, short enough for two lines under a video. */
export interface Phrase {
  readonly text: string
  /** In seconds. */
  readonly from: number
  readonly to: number
}

const LONGEST = 42
/** In seconds. After this much silence, something new begins. */
const PAUSE = 0.7

const endsSentence = (text: string) => /([.!?…]["”»)]?|\n)\s*$/.test(text)

/** Puts words together to phrases. */
export const phrasesOf = (pieces: ReadonlyArray<Piece>): ReadonlyArray<Phrase> => {
  const phrases: Phrase[] = []
  let begun: Phrase | null = null
  const finish = () => {
    const text = begun?.text.replace(/\s+/g, " ").trim() ?? ""
    if (begun !== null && text !== "") phrases.push({ ...begun, text })
    begun = null
  }
  for (const { text, from, to } of pieces) {
    const last: Phrase | null = begun ?? phrases.at(-1) ?? null
    // Commas and spaces often come without a time.
    const start: number = from ?? last?.to ?? 0
    const end = Math.max(start, to ?? start)
    const isWord = /[\p{L}\p{N}]/u.test(text)
    if (begun === null) {
      begun = { text, from: start, to: end }
      continue
    }
    const open: Phrase = begun
    const tooLong = (open.text + text).trim().length > LONGEST
    if (isWord && (endsSentence(open.text) || start - open.to > PAUSE || tooLong)) {
      finish()
      begun = { text, from: start, to: end }
    } else {
      begun = { text: open.text + text, from: open.from, to: Math.max(open.to, end) }
    }
  }
  finish()
  return phrases
}

/** Phrases of a text that someone typed. Long words take longer to say, and that is all we know. */
export const phrasesOfText = (text: string, seconds: number): ReadonlyArray<Phrase> => {
  const words = text.trimStart().match(/\S+\s*/g) ?? []
  const all = words.reduce((sum, word) => sum + word.trimEnd().length + 1, 0)
  let at = 0
  return phrasesOf(
    words.map((word) => {
      const from = at
      at += ((word.trimEnd().length + 1) / all) * seconds
      return { text: word, from, to: at }
    }),
  )
}

/** The whole text, for where the times don't matter. */
export const textOf = (phrases: ReadonlyArray<Phrase>) =>
  phrases.map((phrase) => phrase.text).join(" ")
