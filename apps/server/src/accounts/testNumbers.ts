import { AccountError, type PhoneNumber } from "@tact/api"
import { Duration, Effect } from "effect"

/**
 * +48 100 000 000 to 009, for testers and store reviewers. In Poland "10" only
 * starts the codes for choosing an operator, so no phone can have such a number.
 */
export const isTestNumber = (phone: PhoneNumber) => /^\+4810000000\d$/.test(phone)

/** What happens after a code, by its last digit. Null lets the person in. */
const RESULTS: { readonly [ending: string]: AccountError | null } = {
  1: null,
  2: new AccountError({ reason: "banned", retryAfter: null }),
  3: new AccountError({ reason: "resting", retryAfter: Duration.toMillis(Duration.days(30)) }),
  4: new AccountError({ reason: "codeExpired", retryAfter: null }),
}

/**
 * A code is the last digit of the number, four zeros and the result: 700002 for
 * +48 100 000 007 is "banned". Every other code is wrong.
 */
export const checkTestCode = (phone: PhoneNumber, code: string) => {
  const result =
    code.slice(0, -1) === `${phone.slice(-1)}0000` ? RESULTS[code.slice(-1)] : undefined
  if (result === null) return Effect.void
  return Effect.fail(result ?? new AccountError({ reason: "wrongCode", retryAfter: null }))
}
