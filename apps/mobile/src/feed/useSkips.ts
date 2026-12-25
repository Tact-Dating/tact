import { useAtomSet } from "@effect/atom-react"
import type { UserId } from "@tact/api"
import { useCallback, useEffect, useMemo, useRef } from "react"
import { TactApi } from "../api.ts"

/** Several people that someone goes past quickly are told in one call. In milliseconds. */
const TOGETHER = 3000

/**
 * Tells the server whom someone skipped, so that others come first. Nobody waits for it, and
 * nothing is said when it fails. Only before asking for more people it has to arrive, because
 * the server counts how many are left: `tellNow` says whether it did.
 */
export const useSkips = () => {
  const send = useAtomSet(TactApi.mutation("Skip"), { mode: "promiseExit" })
  const waiting = useRef(new Set<UserId>())
  const last = useRef(Promise.resolve(true))
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  const tellNow = useCallback(() => {
    clearTimeout(timer.current)
    // One after the other, so that the last answer is about all of them.
    last.current = last.current.then(async () => {
      const ids = [...waiting.current]
      if (ids.length === 0) return true
      waiting.current.clear()
      const exit = await send({ payload: { ids } })
      if (exit._tag === "Success") return true
      // They go along with the next ones.
      for (const id of ids) waiting.current.add(id)
      return false
    })
    return last.current
  }, [send])

  const skip = useCallback(
    (skipped: ReadonlyArray<UserId>) => {
      if (skipped.length === 0) return
      for (const id of skipped) waiting.current.add(id)
      clearTimeout(timer.current)
      timer.current = setTimeout(() => void tellNow(), TOGETHER)
    },
    [tellNow],
  )
  return useMemo(() => ({ skip, tellNow }), [skip, tellNow])
}
