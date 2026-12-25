import { useAtomSet } from "@effect/atom-react"
import type { ReportedPage, ReportReason, UserId } from "@tact/api"
import type { Exit } from "effect"
import { useState } from "react"
import { problemOf } from "../account/problems.ts"
import { BLOCKED_KEY, CHATS_KEY, FEED_KEY, TactApi } from "../api.ts"
import { useTexts } from "../texts/useTexts.ts"

const reactivityKeys = [BLOCKED_KEY, CHATS_KEY, FEED_KEY]

/**
 * Blocks or reports someone. Both delete the chat, so they wait for the server. The
 * answer is true once it is done.
 */
export const useLeaving = () => {
  const texts = useTexts()
  const block = useAtomSet(TactApi.mutation("Block"), { mode: "promiseExit" })
  const report = useAtomSet(TactApi.mutation("Report"), { mode: "promiseExit" })
  const [waiting, setWaiting] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  const run = async (call: Promise<Exit.Exit<unknown, unknown>>) => {
    setWaiting(true)
    setProblem(null)
    const wrong = problemOf(await call, texts)
    setWaiting(false)
    setProblem(wrong)
    return wrong === null
  }
  return {
    waiting,
    problem,
    block: (id: UserId) => run(block({ payload: { id }, reactivityKeys })),
    report: (id: UserId, reason: ReportReason, note: string, page?: ReportedPage) =>
      run(report({ payload: { id, reason, note, ...(page && { page }) }, reactivityKeys })),
  }
}
