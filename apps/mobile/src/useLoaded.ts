import { useAtomRefresh, useAtomValue } from "@effect/atom-react"
import { Cause, Option } from "effect"
import { AsyncResult, type Atom } from "effect/reactivity"
import { useEffect, useRef } from "react"
import { notice } from "./errors/notice.ts"
import { isOld } from "./isOld.ts"
import { useAgainOnBack, useReach } from "./offline/useReach.ts"

/** Something from the server, as a screen needs it. */
export interface Loaded<A> {
  /** The last one we know. It stays when asking for a newer one fails. */
  readonly value: A | undefined
  /**
   * There is nothing to show, and nobody is asking for it. Without internet, the app asks by
   * itself once it is back.
   */
  readonly failed: boolean
  readonly again: () => void
}

/**
 * Reads something from the server. `fresh` asks for it again when the screen opens, if the
 * last answer is not from just now, or "always". What we know already shows until then.
 */
export const useLoaded = <A, E>(
  atom: Atom.Atom<AsyncResult.AsyncResult<A, E>>,
  { fresh = false }: { readonly fresh?: boolean | "always" } = {},
): Loaded<A> => {
  const result = useAtomValue(atom)
  const again = useAtomRefresh(atom)
  const reach = useReach()
  useAgainOnBack(atom)
  const value = Option.getOrUndefined(AsyncResult.value(result))
  // What failed on another screen gets another try on this one.
  const missing = value === undefined && !result.waiting && !AsyncResult.isInitial(result)
  const ask = useRef(
    missing || (fresh === "always" && !result.waiting) || (fresh && isOld(result, Date.now())),
  )
  useEffect(() => {
    if (!ask.current) return
    ask.current = false
    again()
  }, [again])
  // No refusal and no lost connection, but something that the app or the server can't cope with.
  const defect =
    AsyncResult.isFailure(result) && Cause.hasDies(result.cause) ? result.cause : undefined
  useEffect(() => {
    if (defect !== undefined) notice("An answer of the server was no use", Cause.squash(defect))
  }, [defect])
  return {
    value,
    failed:
      value === undefined &&
      AsyncResult.isFailure(result) &&
      !result.waiting &&
      reach !== "checking",
    again,
  }
}
