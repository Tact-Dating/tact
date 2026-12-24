import { AccountError } from "@tact/api"
import { Cause, type Exit } from "effect"
import { hoursOrMinutes } from "../chat/timeLeft.ts"
import type { Texts } from "../texts/languages.ts"

const DAY = 24 * 60 * 60 * 1000

export const accountProblem = ({ reason, retryAfter }: AccountError, texts: Texts): string => {
  const wait = retryAfter ?? 0
  switch (reason) {
    case "tooManyCodes":
      return texts.problems.tooManyCodes(hoursOrMinutes(wait, texts))
    case "resting":
      return texts.problems.resting(Math.max(1, Math.ceil(wait / DAY)))
    default:
      return texts.problems[reason]
  }
}

/** What went wrong in a call, or null when it worked. */
export const failureOf = (exit: Exit.Exit<unknown, unknown>): AccountError | "other" | null => {
  if (exit._tag === "Success") return null
  const error = Cause.squash(exit.cause)
  return error instanceof AccountError ? error : "other"
}

export const problemOf = (exit: Exit.Exit<unknown, unknown>, texts: Texts): string | null => {
  const failure = failureOf(exit)
  if (failure === null) return null
  return failure === "other" ? texts.problems.unreachable : accountProblem(failure, texts)
}
