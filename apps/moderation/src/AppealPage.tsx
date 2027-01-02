import { useAtomSet } from "@effect/atom-react"
import type { PastDecision } from "@tact/api/moderation"
import { useState } from "react"
import { addressOf, goOnTo, goTo } from "./address.ts"
import { LOG, Moderation, QUEUE } from "./api.ts"
import { type About, Who } from "./CasePage.tsx"
import { languageOf } from "./CaseReads.tsx"
import { newDecisionId } from "./newDecisionId.ts"
import { Proof } from "./Proof.tsx"
import { appealTitle } from "./questions.ts"
import { Reads } from "./Reads.tsx"
import { afterAppeal, textsIn } from "./reads.ts"
import { Button } from "./ui/button.tsx"
import { Foot, Key, Label, Page, Problem, Slip, Text, Title, Top, Two } from "./ui/parts.tsx"
import { useDecision } from "./useDecision.ts"
import { useKeys } from "./useKeys.ts"
import { appealReasons, dayOf, measures, rules, timeOf } from "./words.ts"

type Waiting = PastDecision & { readonly appeal: NonNullable<PastDecision["appeal"]> }

const isWaiting = (decision: PastDecision): decision is Waiting =>
  decision.appeal !== null && decision.appeal.reversed === null

/** Somebody wants another look. What they say and what we had stand next to each other. */
export function AppealPage({ step, ...about }: About & { step: "reads" | undefined }) {
  const { its, name } = about
  const decision = its.decisions.find(isWaiting)
  if (decision === undefined) {
    return (
      <Page>
        <Top back={addressOf({ at: "todo" })} />
        <Title>This is answered already</Title>
        <Button asChild className="self-start">
          <a href={addressOf({ at: "case", id: its.about, step: "all" })}>
            Everything about {name}
          </a>
        </Button>
      </Page>
    )
  }
  return step === "reads" ? (
    <StaysReads {...about} decision={decision} />
  ) : (
    <WereWeRight {...about} decision={decision} />
  )
}

type Question = About & { readonly decision: Waiting }

const useAnswer = ({ its, decision }: Question) => {
  const save = useAtomSet(Moderation.mutation("DecideAppeal"), { mode: "promiseExit" })
  const [id] = useState(() => newDecisionId(its.about))
  const { waiting, problem, decide } = useDecision()
  const send = (reversed: boolean) =>
    void decide(
      () =>
        save({
          payload: { id, about: its.about, decision: decision.id, reversed },
          reactivityKeys: [QUEUE, LOG],
        }),
      () => goOnTo({ at: "decided", id }),
    )
  return { waiting, problem, send }
}

function WereWeRight(question: Question) {
  const { its, name, desk, decision } = question
  const { measure, rule, note, decidedAt, decidedBy, appeal, cancelled } = decision
  const { waiting, problem, send } = useAnswer(question)
  const reads = { at: "appeal", id: its.about, step: "reads" } as const
  useKeys([() => goTo(reads), () => send(true)])
  const isClosed = measure === "closed"
  // The reports that were answered by this decision.
  const proof = its.reports.filter(
    ({ closedAt }) => closedAt !== null && Math.abs(closedAt - decidedAt) < 60_000,
  )
  const isOwn = decidedBy === desk.moderator
  return (
    <Page>
      <Top back={addressOf({ at: "todo" })} />
      <Title>{appealTitle(name, measure)}</Title>
      <Who {...question} sub={`${measures[measure]}, ${dayOf(decidedAt)}`} />
      <section className="flex flex-col gap-1.5">
        <Label>What {name} says</Label>
        <Slip className="whitespace-pre-wrap">
          <strong>{appealReasons[appeal.reason]}</strong>
          {appeal.note !== "" && <span>“{appeal.note}”</span>}
        </Slip>
      </section>
      <section className="flex flex-col gap-1.5">
        <Label>Why {isOwn ? "you" : decidedBy} decided it</Label>
        <Text className="text-ink">{rules[rule]}</Text>
        {note !== "" && <Text>“{note}”</Text>}
        {cancelled.length > 0 && (
          <Text>
            The app counted it by itself. The dates were to begin on{" "}
            {cancelled.map(timeOf).join("; ")}, and each was cancelled less than a day before.
          </Text>
        )}
        {proof.map((report, at) => (
          <details key={report.id}>
            <summary className="flex min-h-11 cursor-pointer items-center text-[15px] font-medium underline underline-offset-4">
              {proof.length === 1 ? "See the report" : `See report ${at + 1}`}
            </summary>
            <div className="pt-2">
              <Proof report={report} about={its.about} name={name} />
            </div>
          </details>
        ))}
      </section>
      <Text className="text-ink">
        {isOwn && "You decided this yourself, so read it as if someone else had. "}
        Your answer is the last one.
      </Text>
      {its.now === null && (
        <Slip>
          {name} has no account any more, so the app can’t tell the answer. Send it by email too.
        </Slip>
      )}
      <Foot>
        <Problem text={problem} />
        <Two>
          <Button asChild variant="line">
            <a href={addressOf(reads)}>
              <Key>{1}</Key>
              {isClosed ? "Keep it closed" : "It stays"}
            </a>
          </Button>
          <Button disabled={waiting} onClick={() => send(true)}>
            <Key>{2}</Key>
            {isClosed ? "Open it again" : "Take it back"}
          </Button>
        </Two>
      </Foot>
    </Page>
  )
}

function StaysReads(question: Question) {
  const { its, name, decision } = question
  const { measure, rule, note } = decision
  const { waiting, problem, send } = useAnswer(question)
  const hasFacts = measure !== "closed" && note !== ""
  return (
    <Page>
      <Top back={addressOf({ at: "appeal", id: its.about })} />
      <Title>This is what {name} reads</Title>
      <Reads
        language={languageOf(its)}
        screenIn={(each) => afterAppeal(measure, rule, textsIn(each))}
        note={hasFacts ? { text: note, english: null } : null}
      />
      <Text className="text-sm">
        It’s the last answer, so there is no other look after this one.
      </Text>
      <Foot>
        <Problem text={problem} />
        <Button disabled={waiting} onClick={() => send(false)}>
          Send the answer
        </Button>
      </Foot>
    </Page>
  )
}
