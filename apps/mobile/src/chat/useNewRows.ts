import { useState } from "react"
import type { Thread } from "./thread.ts"

/** What the list of a chat shows. */
const rowsOf = ({ pending, messages, status }: Thread) =>
  new Set<string>(
    [...pending, ...messages, ...(status?.date ? [status.date] : [])].map(({ id }) => id),
  )

/** Tells what came while the chat was open from what was there already. */
export const useNewRows = (thread: Thread) => {
  const [before, setBefore] = useState<ReadonlySet<string> | null>(null)
  if (before === null && thread.phase === "open") setBefore(rowsOf(thread))
  return (id: string) => before !== null && !before.has(id)
}
