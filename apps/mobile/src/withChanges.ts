import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"

/** Something that shows already, although the server may not have it yet. */
export interface Change<A> {
  readonly apply: (value: A) => A
  /** When the server had it, or null until then. */
  readonly savedAt: number | null
}

/** What the server said when it saved a change. */
export interface Answer<A> {
  readonly value: A
  readonly at: number
}

/** Whichever is newer: what we asked for, or the answer to a change. */
export const withAnswer = <A, E>(
  result: AsyncResult.AsyncResult<A, E>,
  answer: Answer<A> | null,
): AsyncResult.AsyncResult<A, E> => {
  if (answer === null) return result
  const { value, at } = answer
  const success = AsyncResult.isFailure(result)
    ? Option.getOrUndefined(result.previousSuccess)
    : result
  // Without anything before it, this is from someone who is no longer signed in.
  if (success?._tag !== "Success" || success.timestamp > at) return result
  return AsyncResult.success(value, { timestamp: at, waiting: result.waiting })
}

/** What the server said last, with the changes that it didn't know about then. */
export const withChanges = <A, E>(
  result: AsyncResult.AsyncResult<A, E>,
  changes: ReadonlyArray<Change<A>>,
): AsyncResult.AsyncResult<A, E> => {
  const success = AsyncResult.isFailure(result)
    ? Option.getOrUndefined(result.previousSuccess)
    : result
  if (success?._tag !== "Success") return result
  const missing = changes.filter(({ savedAt }) => savedAt === null || success.timestamp <= savedAt)
  return AsyncResult.map(result, (value) => missing.reduce((now, { apply }) => apply(now), value))
}
