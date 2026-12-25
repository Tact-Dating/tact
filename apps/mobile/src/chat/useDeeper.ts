import { useState } from "react"
import type { Texts } from "../texts/languages.ts"
import { deeperQuestion } from "./deeper.ts"
import type { Thread } from "./thread.ts"

const written = ({ me, messages, pending }: Thread) =>
  pending.length + messages.filter(({ from }) => from === me).length

/**
 * The question to suggest, or null. It is there from when they come in or not at all, so that
 * nothing pushes the chat up while they read, and goes as soon as they write something.
 */
export const useDeeper = (thread: Thread, texts: Texts): string | null => {
  const [before, setBefore] = useState<{ asks: boolean; written: number } | null>(null)
  const question = deeperQuestion(thread, texts)
  if (before === null && thread.phase === "open") {
    setBefore({ asks: question !== null, written: written(thread) })
  }
  return before?.asks && before.written === written(thread) ? question : null
}
