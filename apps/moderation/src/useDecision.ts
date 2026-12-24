import type { Exit } from "effect"
import { useState } from "react"
import { goTo } from "./address.ts"
import { problemIn } from "./api.ts"

/** For a button that decides something. Once the server has it, the queue is shown again. */
export const useDecision = () => {
  const [waiting, setWaiting] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const decide = async (call: Promise<Exit.Exit<unknown, unknown>>) => {
    setWaiting(true)
    setProblem(null)
    const wrong = problemIn(await call)
    setWaiting(false)
    setProblem(wrong)
    if (wrong === null) goTo({ at: "queue" })
  }
  return { waiting, problem, decide }
}
