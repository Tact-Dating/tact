import { useAtomSet } from "@effect/atom-react"
import type { MissedAnswer, UserId } from "@tact/api"
import type { MissedFacts, MissedStep } from "@tact/api/moderation"
import { useState } from "react"
import { LOG, Moderation, QUEUE } from "./api.ts"
import { newDecisionId } from "./newDecisionId.ts"
import { Button } from "./ui/button.tsx"
import { Confirm } from "./ui/confirm.tsx"
import { Badge, Card, CardTitle, Problem } from "./ui/parts.tsx"
import { useDecision } from "./useDecision.ts"
import { shortId, timeOf } from "./words.ts"

const answers: Record<MissedAnswer, string> = {
  missed: "“I missed it”",
  wasThere: "“I was there”",
  calledOff: "“We called it off”",
  notSafe: "“I didn't feel safe”",
}

const steps: Record<MissedStep, { readonly action: string; readonly text: string }> = {
  warning: {
    action: "It counts: warn them",
    text: "They read a warning when they open the app.",
  },
  day: {
    action: "It counts: no messages for 24 hours",
    text: "They can't write to anyone for 24 hours, from when they read it. Their chats lose no time.",
  },
  week: {
    action: "It counts: no messages for 7 days",
    text: "They can't write to anyone for 7 days, from when they read it. Their chats lose no time.",
  },
}

/** Dates for which somebody waited, as both tell it. What they wrote to each other isn't here. */
export function MissedDates({
  about,
  missed,
}: {
  about: UserId
  missed: ReadonlyArray<MissedFacts>
}) {
  if (missed.length === 0) return null
  return (
    <Card>
      <CardTitle>Missed dates</CardTitle>
      <p className="text-sm text-muted-foreground">
        A phone can show that someone was at a place, but not that someone wasn't. So a missing “I'm
        here” proves nothing by itself.
      </p>
      <ul className="flex flex-col divide-y divide-border text-sm">
        {missed.map((each) => (
          <li key={each.date} className="flex flex-col gap-2 py-4 first:pt-0 last:pb-0">
            <Missed about={about} facts={each} />
          </li>
        ))}
      </ul>
    </Card>
  )
}

const stateOf = ({ answer, counts, next }: MissedFacts) => {
  if (next !== null) return "Not decided yet"
  if (answer === null) return "No answer yet"
  return counts ? "Counts" : "Doesn't count"
}

function Missed({ about, facts }: { about: UserId; facts: MissedFacts }) {
  const { startsAt, place, saidBy, hereAt, saidAt, leftAt, answer, answeredAt, next } = facts
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium break-words">
          {[timeOf(startsAt), place].filter(Boolean).join(", ")}
        </span>
        <Badge urgent={next !== null}>{stateOf(facts)}</Badge>
      </div>
      <p>
        {saidBy === null ? "Someone with a deleted account" : `Person ${shortId(saidBy)}`} was there
        at {timeOf(hereAt)}, and still at {timeOf(saidAt)}, when they said that nobody came.
      </p>
      {leftAt !== null && <p>This person left the chat at {timeOf(leftAt)}, after the start.</p>}
      {answer !== null && answeredAt !== null && (
        <p>
          This person says: {answers[answer]}, {timeOf(answeredAt)}.
        </p>
      )}
      {next !== null && <Decide about={about} date={facts.date} next={next} />}
    </>
  )
}

function Decide({
  about,
  date,
  next,
}: {
  about: UserId
  date: MissedFacts["date"]
  next: MissedStep
}) {
  const save = useAtomSet(Moderation.mutation("DecideMissed"), { mode: "promiseExit" })
  const [id] = useState(() => newDecisionId(about))
  const { waiting, problem, decide } = useDecision()
  const send = (counts: boolean) =>
    void decide(save({ payload: { id, date, counts }, reactivityKeys: [QUEUE, LOG] }))
  const { action, text } = steps[next]
  return (
    <>
      <Problem text={problem} />
      <div className="flex flex-wrap gap-2">
        <Confirm
          trigger={<Button disabled={waiting}>{action}</Button>}
          title={`${action}?`}
          action="Decide"
          onConfirm={() => send(true)}
        >
          <p>{text}</p>
          <p>They read that a person decided this, and can ask for another look.</p>
        </Confirm>
        <Confirm
          trigger={
            <Button variant="outline" disabled={waiting}>
              It doesn't count
            </Button>
          }
          title="It doesn't count?"
          action="Decide"
          onConfirm={() => send(false)}
        >
          <p>Nothing happens, and they hear nothing about it.</p>
        </Confirm>
      </div>
    </>
  )
}
