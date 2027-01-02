import { Schema } from "effect"
import { getCountryCallingCode, parsePhoneNumberFromString } from "libphonenumber-js/mobile"

/**
 * We text numbers from the EU, the UK, the Balkans, Ukraine, Belarus and Russia (Bohdan,
 * 2027-01-02), and only mobile ones. That keeps out a common fraud, where someone requests codes
 * for expensive numbers. The country code alone is not enough: +7 is also Kazakhstan, and +44 also
 * Jersey.
 */
const COUNTRIES = [
  // The EU. AX is Åland in Finland.
  ...["AT", "AX", "BE", "BG", "CY", "CZ", "DE", "DK", "EE", "ES", "FI", "FR", "GR", "HR", "HU"],
  ...["IE", "IT", "LT", "LU", "LV", "MT", "NL", "PL", "PT", "RO", "SE", "SI", "SK"],
  // The rest of the Balkans. XK is Kosovo.
  ...["AL", "BA", "ME", "MK", "RS", "XK"],
  ...["BY", "GB", "RU", "UA"],
] as const

const countries: ReadonlySet<string> = new Set(COUNTRIES)
const callingCodes = [...new Set(COUNTRIES.map((country) => getCountryCallingCode(country)))]

/** Every number that could be Polish, also the test numbers, which no phone can have. */
const POLISH = /^\+48[1-9]\d{8}$/

const isServed = (number: string) => {
  if (number.startsWith("+48")) return POLISH.test(number)
  const found = parsePhoneNumberFromString(number)
  return found?.number === number && found.isValid() && countries.has(found.country ?? "")
}

/** Always like "+48512345678", so one phone has one way to be written. */
export const PhoneNumber = Schema.String.check(
  Schema.makeFilter((number: string) => isServed(number) || "Not a number we can text"),
).pipe(Schema.brand("PhoneNumber"))
export type PhoneNumber = typeof PhoneNumber.Type

const isPhoneNumber = Schema.is(PhoneNumber)

/** Reads what a person typed: "512 345 678", "0048 512-345-678", "+380 50 123 4567" and so on. */
export const readPhoneNumber = (typed: string): PhoneNumber | "foreign" | "unfinished" => {
  const compact = typed.replace(/[\s().-]/g, "").replace(/^00/, "+")
  const written = compact.startsWith("+") ? compact : `+48${compact}`
  // Some write the 0 from home after the country code: "+44 07400 123456".
  const found = written.startsWith("+48") ? undefined : parsePhoneNumberFromString(written)
  const number = found?.isValid() ? found.number : written
  if (isPhoneNumber(number)) return number
  const digits = number.slice(1)
  const canBeServed = callingCodes.some(
    (code) => code.startsWith(digits) || digits.startsWith(code),
  )
  return canBeServed && !found?.isValid() ? "unfinished" : "foreign"
}

/** "+48" or "+380" */
export const callingCodeOf = (phone: PhoneNumber) =>
  `+${callingCodes.find((code) => phone.startsWith(`+${code}`)) ?? ""}`

export const CODE_LENGTH = 6

export const PhoneCode = Schema.String.check(Schema.isPattern(/^\d{6}$/))
