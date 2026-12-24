import { useState } from "react"

/**
 * For a button that asks the server something. While it waits it can't be
 * pressed again, and afterwards `problem` says in words what went wrong.
 */
export const useAsk = () => {
  const [waiting, setWaiting] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const ask = async (work: () => Promise<string | null>) => {
    if (waiting) return
    setWaiting(true)
    setProblem(null)
    const outcome = await work().catch((error: unknown) => {
      console.warn(error)
      return "Something went wrong. Try again."
    })
    setProblem(outcome)
    setWaiting(false)
  }
  return { waiting, problem, ask, forget: () => setProblem(null) }
}
