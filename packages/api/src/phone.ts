import { Schema } from "effect"

/**
 * Only Polish numbers for now. That keeps out a common fraud, where someone
 * requests codes for expensive numbers abroad.
 */
export const PhoneNumber = Schema.String.check(Schema.isPattern(/^\+48[1-9]\d{8}$/)).pipe(
  Schema.brand("PhoneNumber"),
)
export type PhoneNumber = typeof PhoneNumber.Type

/**
 * +48 100 000 000 to 009, for testers and store reviewers. In Poland "10" only
 * starts the codes for choosing an operator, so no phone can have such a number.
 */
export const isTestNumber = (phone: PhoneNumber) => /^\+4810000000\d$/.test(phone)

const isPhoneNumber = Schema.is(PhoneNumber)

/** Reads what a person typed: "512 345 678", "0048 512-345-678" and so on. */
export const readPhoneNumber = (typed: string): PhoneNumber | "foreign" | "unfinished" => {
  const compact = typed.replace(/[\s().-]/g, "").replace(/^00/, "+")
  const number = compact.startsWith("+") ? compact : `+48${compact}`
  if (isPhoneNumber(number)) return number
  return "+48".startsWith(number.slice(0, 3)) ? "unfinished" : "foreign"
}

export const CODE_LENGTH = 6

export const PhoneCode = Schema.String.check(Schema.isPattern(/^\d{6}$/))
