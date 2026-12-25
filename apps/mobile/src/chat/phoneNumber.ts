import { type CountryCode, parsePhoneNumberFromString } from "libphonenumber-js/mobile"
import { plain } from "../words.ts"
import type { Thread } from "./thread.ts"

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
const prepare = (text: string) => {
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
const undisguise = (text: string) =>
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
const RUN = /(?<![\p{L}\d_=@])(?:\+\s?)?\(?\d(?:[\s()./-]{0,3}\d)*/gu

/** The same thing again and again between digits: "5*1*2", "512 and 345 and 678". */
const DIVIDED = /\d{1,4}(\D{1,10}?)\d{1,4}(?:\1\d{1,4})+/gu

/** Whoever writes a number without its country has it from one of these. */
const countriesOf = (digits: string): ReadonlyArray<CountryCode> => {
  if (digits.startsWith("0")) return ["PL", "UA", "DE", "GB", "FR"]
  return digits.startsWith("8") && digits.length === 11 ? ["RU", "BY"] : ["PL", "UA", "ES", "DE"]
}

interface PhoneNumber {
  /** The same for every way to write it. */
  readonly id: string
  /** Grouped the way its country does it. */
  readonly shown: string
}

const read = (run: string): PhoneNumber | null => {
  const digits = run.replace(/\D/g, "")
  if (digits.length < 9 || digits.length > 15) return null
  if (run.startsWith("+")) {
    const number = parsePhoneNumberFromString(`+${digits}`)
    return number?.isPossible() ? { id: number.number, shown: number.formatInternational() } : null
  }
  for (const country of countriesOf(digits)) {
    const number = parsePhoneNumberFromString(digits, country)
    if (number?.isValid()) {
      const hasCountry = digits.startsWith("00") || digits.startsWith(number.countryCallingCode)
      return {
        id: number.number,
        shown: hasCountry ? number.formatInternational() : number.formatNational(),
      }
    }
  }
  // "380 50 123 45 67", as in links to WhatsApp.
  const number = digits.length > 10 ? parsePhoneNumberFromString(`+${digits}`) : undefined
  return number?.isValid() ? { id: number.number, shown: number.formatInternational() } : null
}

/** A run can begin or end with something else: "after 7 512 345 678". */
const readRun = (run: string) =>
  read(run) ?? read(run.replace(/^\d{1,2}\s+/, "")) ?? read(run.replace(/\s+\d{1,2}$/, ""))

const inRuns = (text: string) => [...text.matchAll(RUN)].flatMap(([run]) => readRun(run) ?? [])

export const phoneNumbersIn = (text: string): ReadonlyArray<PhoneNumber> => {
  const prepared = prepare(text)
  const found = inRuns(prepared)
  if (found.length > 0) return found
  const plainly = undisguise(prepared)
  const disguised = plainly === prepared ? [] : inRuns(plainly)
  if (disguised.length > 0) return disguised
  return [...plainly.matchAll(DIVIDED)].flatMap(([run]) => read(run) ?? [])
}

/** So many messages can have a part of the number. */
const PARTS = 9
const hasLetters = /\p{L}/u

/** A number that this message completes: "My number is 512", "345", "678". */
const completed = (draft: string, mine: ReadonlyArray<string>) => {
  let joined = prepare(draft)
  if (hasLetters.test(joined) || !/\d/.test(joined)) return []
  for (const before of mine.slice(-PARTS + 1).reverse()) {
    const part = prepare(before)
    const end = part.match(/\+?\d[\d\s()./-]*$/)?.[0]
    if (end === undefined) return []
    joined = `${end.trim()} ${joined}`
    const found = phoneNumbersIn(joined)
    if (found.length > 0) return found
    if (hasLetters.test(part)) return []
  }
  return []
}

/**
 * The phone number that someone is about to share, or null. One that is in the chat already is
 * no news to anyone. Only this phone reads the messages for it.
 */
export const numberToAskAbout = (
  draft: string,
  { me, messages, pending }: Pick<Thread, "me" | "messages" | "pending">,
): string | null => {
  const mine = [...messages.filter(({ from }) => from === me), ...pending].map(({ text }) => text)
  const found = [...phoneNumbersIn(draft), ...completed(draft, mine)]
  if (found.length === 0) return null
  const known = new Set(
    [...messages, ...pending].flatMap(({ text }) => phoneNumbersIn(text).map(({ id }) => id)),
  )
  return found.find(({ id }) => !known.has(id))?.shown ?? null
}
