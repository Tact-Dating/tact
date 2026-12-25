import { useAtomRefresh, useAtomValue } from "@effect/atom-react"
import { LOG_PAGE, type LogEntry } from "@tact/api/moderation"
import { useMemo, useState } from "react"
import { addressOf } from "./address.ts"
import { LOG, Moderation } from "./api.ts"
import { Loaded } from "./Loaded.tsx"
import { Button } from "./ui/button.tsx"
import { Card, CardTitle } from "./ui/parts.tsx"
import { deeds, outcomeOf, shortId, timeOf } from "./words.ts"

/** Who opened and decided what. */
export function LogPage() {
  /** The number that each page starts after. */
  const [pages, setPages] = useState<ReadonlyArray<number | null>>([null])
  return (
    <Card>
      <CardTitle>Log</CardTitle>
      {pages.map((before) => (
        <Page
          key={before ?? "newest"}
          before={before}
          onMore={before === pages.at(-1) ? (last) => setPages((all) => [...all, last]) : undefined}
        />
      ))}
    </Card>
  )
}

function Page({
  before,
  onMore,
}: {
  before: number | null
  onMore: ((last: number) => void) | undefined
}) {
  const atom = useMemo(
    () => Moderation.query("ListLog", { before }, { reactivityKeys: [LOG] }),
    [before],
  )
  const result = useAtomValue(atom)
  const refresh = useAtomRefresh(atom)
  return (
    <Loaded result={result} onRetry={refresh}>
      {(entries) => {
        const last = entries.at(-1)
        return (
          <>
            {entries.length === 0 && before === null && (
              <p className="text-sm text-muted-foreground">Nothing yet.</p>
            )}
            <ul className="flex flex-col divide-y divide-border text-sm">
              {entries.map((entry) => (
                <Entry key={entry.number} entry={entry} />
              ))}
            </ul>
            {onMore && last && entries.length === LOG_PAGE && (
              <Button variant="outline" className="self-start" onClick={() => onMore(last.number)}>
                Show older ones
              </Button>
            )}
          </>
        )
      }}
    </Loaded>
  )
}

const Entry = ({ entry }: { entry: LogEntry }) => (
  <li className="grid gap-x-4 gap-y-1 py-2.5 sm:grid-cols-[11rem_8rem_1fr_auto]">
    <time className="text-muted-foreground">{timeOf(entry.at)}</time>
    <span>{entry.moderator}</span>
    <span className="min-w-0 break-words">
      {deeds[entry.did]}
      {entry.outcome !== "" && `: ${outcomeOf(entry.outcome)}`}
    </span>
    <a href={addressOf({ at: "case", id: entry.about })} className="underline underline-offset-4">
      Person {shortId(entry.about)}
    </a>
  </li>
)
