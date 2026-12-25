import { useState } from "react"
import { firstSeq, type Thread } from "./thread.ts"

interface Before {
  readonly rows: ReadonlySet<string>
  /** Older messages that are loaded later were there before too. */
  readonly from: number
}

/** What the list of a chat shows. */
const rowsOf = ({ pending, messages, status }: Thread) => [
  ...[...pending, ...messages].map(({ id }): string => id),
  ...(status?.date ? [status.date.id] : []),
]

const withOlder = ({ rows, from }: Before, thread: Thread): Before => ({
  rows: new Set([
    ...rows,
    ...thread.messages.filter(({ seq }) => seq < from).map(({ id }): string => id),
  ]),
  from: firstSeq(thread),
})

/** Tells what came while the chat was open from what was there already. */
export const useNewRows = (thread: Thread) => {
  const [before, setBefore] = useState<Before | null>(null)
  if (before === null) {
    if (thread.phase === "open") {
      setBefore({ rows: new Set(rowsOf(thread)), from: firstSeq(thread) })
    }
  } else if (before.from !== firstSeq(thread)) setBefore(withOlder(before, thread))
  return (id: string) => before !== null && !before.rows.has(id)
}
