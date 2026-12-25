import { AsyncResult } from "effect/reactivity"

/** For so long an answer is good enough, in milliseconds. */
const GOOD_FOR = 60_000

/** Whether to ask again. Not while an answer is on its way. */
export const isOld = (result: AsyncResult.AsyncResult<unknown, unknown>, now: number) =>
  !result.waiting &&
  !AsyncResult.isInitial(result) &&
  !(AsyncResult.isSuccess(result) && result.timestamp > now - GOOD_FOR)
