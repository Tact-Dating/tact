import { useAtomRefresh, useAtomValue } from "@effect/atom-react"
import { APPEAL_ANSWERED_WITHIN } from "@tact/api"
import type { Queue, WaitingAppeal, WaitingCase, WaitingPhoto } from "@tact/api/moderation"
import { Duration } from "effect"
import { type ReactNode, useEffect } from "react"
import { addressOf, type Place } from "./address.ts"
import { queueAtom } from "./api.ts"
import { Loaded } from "./Loaded.tsx"
import { Button } from "./ui/button.tsx"
import { Badge, Card, CardTitle } from "./ui/parts.tsx"
import { dayOf, measures, reasons, shortId, waitingFor } from "./words.ts"

/** Everything that waits for someone, the most urgent first. */
export function QueuePage() {
  const result = useAtomValue(queueAtom)
  const refresh = useAtomRefresh(queueAtom)
  useEffect(() => {
    refresh()
    const timer = setInterval(refresh, 60_000)
    return () => clearInterval(timer)
  }, [refresh])
  return (
    <Loaded result={result} onRetry={refresh}>
      {({ queue }) => <Waiting queue={queue} onRefresh={refresh} />}
    </Loaded>
  )
}

function Waiting({ queue, onRefresh }: { queue: Queue; onRefresh: () => void }) {
  const now = Date.now()
  return (
    <div className="flex flex-col gap-6">
      <Part
        title="Reported people"
        empty="No open reports."
        all={queue.cases}
        keyOf={(c) => c.about}
      >
        {(each: WaitingCase) => (
          <Line to={{ at: "case", id: each.about }} since={each.since} now={now}>
            <span className="font-medium">
              {each.reports === 1 ? "1 report" : `${each.reports} reports`}
            </span>
            {each.reasons.map((reason) => (
              <Badge key={reason} urgent={reason === "under18"}>
                {reasons[reason]}
              </Badge>
            ))}
          </Line>
        )}
      </Part>
      <Part title="Appeals" empty="No open appeals." all={queue.appeals} keyOf={(a) => a.decision}>
        {(each: WaitingAppeal) => (
          <Line to={{ at: "case", id: each.about }} since={each.since} now={now}>
            <span className="font-medium">{measures[each.measure]}</span>
            <Badge>Decided by {each.decidedBy}</Badge>
            <Badge urgent={answerBy(each) - now < 3 * DAY}>Answer by {dayOf(answerBy(each))}</Badge>
          </Line>
        )}
      </Part>
      <Part
        title="Photos and videos"
        empty="None are waiting."
        all={queue.photos}
        keyOf={(p) => p.id}
      >
        {(each: WaitingPhoto) => (
          <Line to={{ at: "photo", id: each.id }} since={each.since} now={now}>
            <span className="font-medium">
              {each.isVideo ? "Video" : "Photo"} {shortId(each.id)}
            </span>
            <Badge>
              {each.state === "asked" ? "The owner asks for a person" : "Not checked yet"}
            </Badge>
            {each.refusedBy !== null && <Badge>Refused by {each.refusedBy}</Badge>}
          </Line>
        )}
      </Part>
      <Button variant="outline" className="self-start" onClick={onRefresh}>
        Look again
      </Button>
    </div>
  )
}

const DAY = Duration.toMillis(Duration.days(1))
const answerBy = ({ since }: WaitingAppeal) => since + Duration.toMillis(APPEAL_ANSWERED_WITHIN)

function Part<A>({
  title,
  empty,
  all,
  keyOf,
  children,
}: {
  title: string
  empty: string
  all: ReadonlyArray<A>
  keyOf: (each: A) => string
  children: (each: A) => ReactNode
}) {
  return (
    <Card>
      <CardTitle>
        {title} <span className="text-muted-foreground">{all.length}</span>
      </CardTitle>
      {all.length === 0 ? (
        <p className="text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-border">
          {all.map((each) => (
            <li key={keyOf(each)}>{children(each)}</li>
          ))}
        </ul>
      )}
    </Card>
  )
}

const Line = ({
  to,
  since,
  now,
  children,
}: {
  to: Place
  since: number
  now: number
  children: ReactNode
}) => (
  <a
    href={addressOf(to)}
    className="flex flex-wrap items-center gap-2 rounded-md px-2 py-3 text-sm outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
  >
    {children}
    <span className="ml-auto text-muted-foreground">Waiting {waitingFor(since, now)}</span>
  </a>
)
