import { AsYouType } from "libphonenumber-js/min"

/** Where a number without a country code is from. */
const HOME = "PL"

/**
 * Groups a number, also an unfinished one, the way its country writes it:
 * "+48 512 345 678", "+44 7700 900123".
 */
export const formatPhone = (number: string) => {
  const formatted = new AsYouType(HOME).input(number.replace(/^00/, "+"))
  // Our test numbers, +48 100 000 000 to 009. No real Polish number starts with
  // 10, so the library leaves them in one piece.
  return formatted.replace(/^(\+48 )?(10\d)(\d{1,3})(\d{0,3})$/, (_, code = "", ...groups) =>
    `${code}${groups.slice(0, 3).join(" ")}`.trimEnd(),
  )
}

const digitsOf = (text: string) => text.replace(/\D/g, "")

/** Whether `long` is `short` with one more digit somewhere before its end. */
const hasOneMoreInside = (long: string, short: string) => {
  if (long.length !== short.length + 1 || long.startsWith(short)) return false
  const at = [...long].findIndex((digit, index) => digit !== short[index])
  return long.slice(at + 1) === short.slice(at)
}

/**
 * What a number field shows after `before` was changed to `next`. Fixing one
 * digit in the middle moves nothing, because the cursor would jump. The field
 * groups the number again when the person leaves it or goes on typing at the end.
 */
export const retypePhone = (before: string, next: string) => {
  const typed = next.replace(/[^+\d ]/g, "")
  const [old, now] = [digitsOf(before), digitsOf(typed)]
  const isInside = hasOneMoreInside(old, now) || hasOneMoreInside(now, old)
  // Without this, a deleted space would come straight back.
  const isDeletedSpace = now === old && typed.length === before.length - 1
  return isInside || isDeletedSpace ? typed : formatPhone(typed)
}
