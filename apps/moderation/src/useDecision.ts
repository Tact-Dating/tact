import type { Exit } from "effect"
import { useRef, useState } from "react"
import { problemIn } from "./api.ts"

/** For a button that asks the server for something: one call at a time, and what went wrong. */
export const useDecision = () => {
  const [waiting, setWaiting] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  // Two taps in the same moment would both still see `waiting` as false.
  const busy = useRef(false)
  const decide = async <A>(
    call: () => Promise<Exit.Exit<A, unknown>>,
    then: (answer: A) => void,
  ) => {
    if (busy.current) return
    busy.current = true
    setWaiting(true)
    setProblem(null)
    const exit = await call()
    busy.current = false
    setWaiting(false)
    setProblem(problemIn(exit))
    if (exit._tag === "Success") then(exit.value)
  }
  return { waiting, problem, decide }
}
