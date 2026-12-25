import { plain } from "./words.ts"

// From 0 to 9. People write in any language, whatever the app is set to.
const DIGITS = new Map(
  [
    "zero oh null cero нуль ноль",
    "one jeden один eins uno",
    "two dwa два zwei zwo dos",
    "three trzy три drei tres",
    "four cztery чотири четыре vier cuatro",
    "five pięć п'ять пять fünf cinco",
    "six sześć шість шесть sechs seis",
    "seven siedem сім семь sieben siete",
    "eight osiem вісім восемь acht ocho",
    "nine dziewięć дев'ять девять neun nueve",
  ].flatMap((words, digit) =>
    words.split(" ").map((word) => [plain(word), String(digit)] as const),
  ),
)

/** Not a phone number, although it can have as many digits as one. */
const OTHERS = [
  // 25.12.2026, 2026-12-25
  /(?<![\d+]|\d[./-])(?:0?[1-9]|[12]\d|3[01])([./-])(?:0?[1-9]|1[0-2])\1(?:19|20)?\d{2}(?![./-]?\d)/g,
  /(?<![\d+]|\d[./-])(?:19|20)\d{2}([./-])(?:0?[1-9]|1[0-2])\1(?:0?[1-9]|[12]\d|3[01])(?![./-]?\d)/g,
  // 19:40
  /(?<!\d)\d{1,2}:\d{2}(?!\d)/g,
  // 00-123 Warszawa
  /(?<!\d)\d{2}-\d{3}(?=\s+\p{Lu})/gu,
  // 52.2297, 21.0122
  /-?\d{1,3}\.\d{3,}\s*,\s*-?\d{1,3}\.\d{3,}/g,
  // €120 000 000, 120 000 000 zł
  /[€$£]\s?\d{1,3}(?:[\s.,]?\d{3})*/g,
  /\d{1,3}(?:[\s.,]?\d{3})*(?:[.,]\d{2})?\s?(?:[€$£₽₴]|(?:zł|zl|pln|eur|euro|usd|gbp|uah|грн|руб|rub)(?!\p{L}))/giu,
]

/** Digits of other alphabets. Each set of ten starts at a multiple of 16, or 6 after one. */
const digitOf = (digit: string) => {
  const code = digit.codePointAt(0) ?? 0
  const start = code - (code % 16)
  return String(code - (/\p{Nd}/u.test(String.fromCodePoint(start)) ? start : start + 6))
}

/** The text with every digit as a digit, and without what only looks like a number. */
export const withDigits = (text: string) => {
  const digits = text
    .normalize("NFKC")
    // Among them are the parts that make an emoji out of a digit.
    .replace(/[\u200b-\u200f\u2060]|\u20e3|\ufe0f/g, "")
    .replace(/(?![0-9])\p{Nd}/gu, digitOf)
    .replace(/\p{Pd}/gu, "-")
    .replace(/\p{L}[\p{L}\p{M}'’ʼ`]*/gu, (word) => DIGITS.get(plain(word)) ?? word)
  return OTHERS.reduce((left, other) => left.replace(other, " ; "), digits)
}

/** Letters that look like a digit, Latin and Cyrillic ones. */
const LOOK_ALIKES = new Map(
  ["oOоОοΟQD", "lIiіІıӏ|!", "zZ", "зЗэЭE", "чЧA", "sSѕЅ", "bбG", "T", "BВ", "gq"].flatMap(
    (letters, digit) => [...letters].map((letter) => [letter, String(digit)] as const),
  ),
)
const lookAlikes = [...LOOK_ALIKES.keys()].join("").replace("|", "\\|")
const DISGUISED = new RegExp(`(?<![\\p{L}\\d])[\\d${lookAlikes}]+(?![\\p{L}\\d])`, "gu")
const ends = { before: /(\d*)[\s()./-]*$/, after: /^[\s()./-]*(\d*)/ }

/**
 * Puts digits where letters stand for them: "5I2 34S 678". Short words are made of such letters
 * too, so without a digit in it, a word counts only between digits, and a single letter only
 * between single ones.
 */
export const undisguise = (text: string) =>
  text.replace(DISGUISED, (word, at: number) => {
    if (/^\d+$/.test(word)) return word
    // At the end it is only a loud sentence.
    const [, letters = "", loud = ""] = word.match(/^(.*?)([!|]*)$/) ?? []
    if (!/\d/.test(letters)) {
      const before = text.slice(0, at).match(ends.before)?.[1] ?? ""
      const after = text.slice(at + word.length).match(ends.after)?.[1] ?? ""
      if (before === "" || after === "") return word
      if (letters.length < 2 && (before.length > 1 || after.length > 1)) return word
    }
    return [...letters].map((letter) => LOOK_ALIKES.get(letter) ?? letter).join("") + loud
  })

/** Digits with only a little between them. A part of a name or a link isn't one. */
export const DIGIT_RUN = /(?<![\p{L}\d_=@])(?:\+\s?)?\(?\d(?:[\s()./-]{0,3}\d)*/gu

/** The same thing again and again between digits: "5*1*2", "512 and 345 and 678". */
export const DIVIDED_DIGITS = /\d{1,4}(\D{1,10}?)\d{1,4}(?:\1\d{1,4})+/gu
