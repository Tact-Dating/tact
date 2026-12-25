import { useAtomRefresh, useAtomValue } from "@effect/atom-react"
import { Option } from "effect"
import { AsyncResult, type Atom } from "effect/reactivity"
import { useEffect, useRef } from "react"
import { isOld } from "./isOld.ts"

/** Something from the server, as a screen needs it. */
export interface Loaded<A> {
  /** The last one we know. It stays when asking for a newer one fails. */
  readonly value: A | undefined
  /** There is nothing to show, and nobody is asking for it any more. */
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
  return {
    value,
    failed: value === undefined && AsyncResult.isFailure(result) && !result.waiting,
    again,
  }
}
