import { AccountError } from "@tact/api"
import { Cause, type Exit } from "effect"
import { hoursOrMinutes } from "../chat/timeLeft.ts"

const DAY = 24 * 60 * 60 * 1000

const UNREACHABLE = "Can't reach Tact right now. Try again in a moment."

export const accountProblem = ({ reason, retryAfter }: AccountError): string => {
  const wait = retryAfter ?? 0
  switch (reason) {
    case "wrongCode":
      return "That's not the code we sent. Check it and try again."
    case "codeExpired":
      return "This code doesn't work anymore. Send a new one."
    case "tooManyCodes":
      return `Too many codes. You can get a new one in ${hoursOrMinutes(wait)}.`
    case "notVerified":
      return "That login could not be confirmed. Try again."
    case "unavailable":
      return "This way to sign in isn't working right now. Try another one."
    case "resting": {
      const days = Math.max(1, Math.ceil(wait / DAY))
      return `This login was on another account until recently. It can be used again in ${days} ${days === 1 ? "day" : "days"}.`
    }
    case "taken":
      return "This login is on another account. If that account is yours, sign out here and sign in with it."
    case "otherWay":
      return "You already have an account with this email. Sign in the way you did before."
    case "confirmFirst":
      return "That took too long. Please start again."
    case "lastWay":
      return "This is your only way in, so it stays."
    case "tooYoung":
      return "You need to be 18 to join."
  }
}

/** What went wrong in a call, or null when it worked. */
export const failureOf = (exit: Exit.Exit<unknown, unknown>): AccountError | "other" | null => {
  if (exit._tag === "Success") return null
  const error = Cause.squash(exit.cause)
  return error instanceof AccountError ? error : "other"
}

export const problemOf = (exit: Exit.Exit<unknown, unknown>): string | null => {
  const failure = failureOf(exit)
  if (failure === null) return null
  return failure === "other" ? UNREACHABLE : accountProblem(failure)
}
