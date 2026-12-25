import { DIGIT_RUN, DIVIDED_DIGITS, undisguise, withDigits } from "@tact/api"
import { type CountryCode, parsePhoneNumberFromString } from "libphonenumber-js/mobile"
import type { Thread } from "./thread.ts"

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

const inRuns = (text: string) =>
  [...text.matchAll(DIGIT_RUN)].flatMap(([run]) => readRun(run) ?? [])

export const phoneNumbersIn = (text: string): ReadonlyArray<PhoneNumber> => {
  const prepared = withDigits(text)
  const found = inRuns(prepared)
  if (found.length > 0) return found
  const plainly = undisguise(prepared)
  const disguised = plainly === prepared ? [] : inRuns(plainly)
  if (disguised.length > 0) return disguised
  return [...plainly.matchAll(DIVIDED_DIGITS)].flatMap(([run]) => read(run) ?? [])
}

/** So many messages can have a part of the number. */
const PARTS = 9
const hasLetters = /\p{L}/u

/** A number that this message completes: "My number is 512", "345", "678". */
const completed = (draft: string, mine: ReadonlyArray<string>) => {
  let joined = withDigits(draft)
  if (hasLetters.test(joined) || !/\d/.test(joined)) return []
  for (const before of mine.slice(-PARTS + 1).reverse()) {
    const part = withDigits(before)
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
