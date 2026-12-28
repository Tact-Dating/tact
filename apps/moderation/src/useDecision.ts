import type { Exit } from "effect"
import { useState } from "react"
import { goTo } from "./address.ts"
import { problemIn } from "./api.ts"

export const backToQueue = () => goTo({ at: "queue" })

/** For a button that decides something. Once the server has it, the queue is shown again. */
export const useDecision = () => {
  const [waiting, setWaiting] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const decide = async <A>(
    call: Promise<Exit.Exit<A, unknown>>,
    then: (answer: A) => void = backToQueue,
  ) => {
    setWaiting(true)
    setProblem(null)
    const exit = await call
    setWaiting(false)
    setProblem(problemIn(exit))
    if (exit._tag === "Success") then(exit.value)
  }
  return { waiting, problem, decide }
}
