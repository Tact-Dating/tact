import { useAtomSet } from "@effect/atom-react"
import type { MissedAnswer } from "@tact/api"
import type { MissedFacts, MissedStep } from "@tact/api/moderation"
import { useState } from "react"
import { addressOf, goOnTo, goTo } from "./address.ts"
import { LOG, Moderation, QUEUE } from "./api.ts"
import { type About, Who } from "./CasePage.tsx"
import { languageOf } from "./CaseReads.tsx"
import { newDecisionId } from "./newDecisionId.ts"
import { missedTitle } from "./questions.ts"
import { Reads } from "./Reads.tsx"
import { afterMissed, textsIn } from "./reads.ts"
import { Button } from "./ui/button.tsx"
import { cn } from "./ui/cn.ts"
import { Foot, Key, Label, Page, Problem, Text, Title, Top, Two } from "./ui/parts.tsx"
import { useDecision } from "./useDecision.ts"
import { useKeys } from "./useKeys.ts"
import { clockTime, longDay, shortDay } from "./words.ts"

const answers: Record<MissedAnswer, string> = {
  missed: "I missed it",
  wasThere: "I was there",
  calledOff: "We called it off",
  notSafe: "I didn’t feel safe",
}
export const saysOf = (answer: MissedAnswer) => `“${answers[answer]}”`

const follows: Record<MissedStep, (name: string) => string> = {
  warning: (name) => `If it counts, ${name} reads a warning.`,
  day: (name) => `It’s the second within 14 days. If it counts, ${name} can’t write for 24 hours.`,
  week: (name) =>
    `It’s at least the third within 14 days. If it counts, ${name} can’t write for 7 days.`,
}
const actions: Record<MissedStep, string> = {
  warning: "Send the warning",
  day: "No messages for 24 hours",
  week: "No messages for 7 days",
}

/** A date for which somebody waited. What the two wrote to each other isn't here. */
export function MissedPage({ step, ...about }: About & { step: "reads" | undefined }) {
  const { its, name } = about
  const waits = its.missed.find(({ next }) => next !== null)
  if (waits === undefined || waits.next === null) {
    return (
      <Page>
        <Top back={addressOf({ at: "todo" })} />
        <Title>This is decided already</Title>
        <Button asChild className="self-start">
          <a href={addressOf({ at: "case", id: its.about, step: "all" })}>
            Everything about {name}
          </a>
        </Button>
      </Page>
    )
  }
  const question = { ...about, facts: waits, next: waits.next }
  return step === "reads" ? <MissedReads {...question} /> : <TheEvening {...question} />
}

type Question = About & { readonly facts: MissedFacts; readonly next: MissedStep }

const useAnswer = ({ its, facts }: Question) => {
  const save = useAtomSet(Moderation.mutation("DecideMissed"), { mode: "promiseExit" })
  const [id] = useState(() => newDecisionId(its.about))
  const { waiting, problem, decide } = useDecision()
  const send = (counts: boolean) =>
    void decide(
      () =>
        save({
          payload: { id, about: its.about, date: facts.date, counts },
          reactivityKeys: [QUEUE, LOG],
        }),
      () => goOnTo({ at: "decided", id }),
    )
  return { waiting, problem, send }
}

const DAY = 24 * 60 * 60 * 1000

/** The evening as it went, in the order of time. */
function TheEvening(question: Question) {
  const { its, name, facts, next } = question
  const { waiting, problem, send } = useAnswer(question)
  const reads = { at: "missed", id: its.about, step: "reads" } as const
  useKeys([() => send(false), () => goTo(reads)])
  const { startsAt, place, hereAt, saidAt, leftAt, answer, answeredAt } = facts
  const events = [
    { at: hereAt, isAbout: false, text: "The other person is at the place. The phone shows it." },
    ...(leftAt === null
      ? []
      : [{ at: leftAt, isAbout: true, text: `${name} leaves the chat instead of cancelling.` }]),
    { at: saidAt, isAbout: false, text: "The other person is still there, and says: nobody came." },
    ...(answer === null || answeredAt === null
      ? []
      : [
          {
            at: answeredAt,
            isAbout: true,
            text: `${name} says: ${saysOf(answer)}.${
              answer === "wasThere" ? ` ${name}’s phone never showed it.` : ""
            }`,
          },
        ]),
  ].toSorted((a, b) => a.at - b.at)
  const before = its.missed.filter(({ counts }) => counts === true).length
  return (
    <Page>
      <Top back={addressOf({ at: "todo" })} />
      <Title>{missedTitle(name)}</Title>
      <Who
        {...question}
        sub={
          before === 0
            ? "No missed date counts yet"
            : before === 1
              ? "One missed date counts already"
              : `${before} missed dates count already`
        }
      />
      <Label className="text-ink">
        {[longDay(startsAt), clockTime(startsAt), place].filter(Boolean).join(", ")}
      </Label>
      <ol className="flex flex-col gap-2">
        {events.map(({ at, isAbout, text }) => (
          <li key={at} className="flex items-start gap-3">
            <time className="w-14 shrink-0 pt-2.5 text-[15px] font-semibold">
              {Math.abs(at - startsAt) > DAY / 2 && (
                <span className="block text-[13px] font-normal text-soft">{shortDay(at)}</span>
              )}
              {clockTime(at)}
            </time>
            <span
              className={cn(
                "min-w-0 flex-1 rounded-md px-3.5 py-2.5 leading-snug break-words",
                isAbout ? "bg-peach" : "bg-mint",
              )}
            >
              {text}
            </span>
          </li>
        ))}
      </ol>
      <Text className="text-sm">A phone that shows nothing proves nothing by itself.</Text>
      <Foot>
        <Problem text={problem} />
        <Two>
          <Button variant="line" disabled={waiting} onClick={() => send(false)}>
            <Key>{1}</Key>
            Doesn’t count
          </Button>
          <Button asChild>
            <a href={addressOf(reads)}>
              <Key>{2}</Key>
              It counts
            </a>
          </Button>
        </Two>
        <Text className="text-sm">{follows[next](name)}</Text>
      </Foot>
    </Page>
  )
}

function MissedReads(question: Question) {
  const { its, name, facts, next } = question
  const { waiting, problem, send } = useAnswer(question)
  const [now] = useState(() => Date.now())
  return (
    <Page>
      <Top back={addressOf({ at: "missed", id: its.about })} />
      <Title>This is what {name} reads</Title>
      <Reads
        language={languageOf(its)}
        screenIn={(each) => afterMissed(next, facts.startsAt, now, textsIn(each))}
        note={null}
      />
      {next !== "warning" && (
        <Text className="text-sm">
          The time begins when {name} reads it, so it can end later than it says here.
        </Text>
      )}
      <Foot>
        <Problem text={problem} />
        <Button variant="danger" disabled={waiting} onClick={() => send(true)}>
          {actions[next]}
        </Button>
      </Foot>
    </Page>
  )
}
