import { useAtomSet } from "@effect/atom-react"
import type { UserId } from "@tact/api"
import { useCallback, useEffect, useRef } from "react"
import { TactApi } from "../api.ts"

/** Several people that someone goes past quickly are told in one call. In milliseconds. */
const TOGETHER = 3000

/**
 * Tells the server whom someone skipped, each only once, so that others come first in
 * the next days. Nobody waits for it, and nothing is said when it fails.
 */
export const useSkips = () => {
  const send = useAtomSet(TactApi.mutation("Skip"), { mode: "promiseExit" })
  const told = useRef(new Set<UserId>())
  const waiting = useRef(new Set<UserId>())
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  return useCallback(
    (skipped: ReadonlyArray<UserId>) => {
      const fresh = skipped.filter((id) => !told.current.has(id))
      if (fresh.length === 0) return
      for (const id of fresh) {
        told.current.add(id)
        waiting.current.add(id)
      }
      clearTimeout(timer.current)
      timer.current = setTimeout(async () => {
        const ids = [...waiting.current]
        waiting.current.clear()
        const exit = await send({ payload: { ids } })
        // They go along with the next ones.
        if (exit._tag === "Failure") for (const id of ids) waiting.current.add(id)
      }, TOGETHER)
    },
    [send],
  )
}
