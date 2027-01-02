import { useAtomSet } from "@effect/atom-react"
import type { DecisionId } from "@tact/api"
import type { WaitingDecision } from "@tact/api/moderation"
import { addressOf, goOnTo, type Place } from "./address.ts"
import { type Desk, LOG, Moderation, QUEUE } from "./api.ts"
import { endingOf } from "./history.ts"
import { nameIn, questionsOf } from "./questions.ts"
import { Sign } from "./TodoPage.tsx"
import { Button } from "./ui/button.tsx"
import { cn } from "./ui/cn.ts"
import { Icon } from "./ui/icons.tsx"
import { DarkPage, Heading, Problem, Text, Tile, Title } from "./ui/parts.tsx"
import { useDecision } from "./useDecision.ts"
import { useNow } from "./useNow.ts"
import { clockTime } from "./words.ts"

/** The next question, so nobody has to go back to the list each time. */
export function Next({ desk }: { desk: Desk }) {
  const questions = questionsOf(desk, useNow())
  const [next] = questions
  if (next === undefined) {
    return (
      <div className="mt-auto flex flex-col gap-3">
        <Heading>That was the last one</Heading>
        <Button asChild variant="butter">
          <a href={addressOf({ at: "todo" })}>Back to the list</a>
        </Button>
      </div>
    )
  }
  return (
    <div className="mt-auto flex flex-col gap-3">
      <p className="text-[15px]">Next, {questions.length} left</p>
      <a
        href={addressOf(next.to)}
        className="flex items-center gap-3.5 rounded-md bg-white p-4 text-ink"
      >
        <Sign question={next} people={desk.people} />
        <span className="min-w-0 flex-1">
          <span className="block font-serif text-[22px] leading-[1.15] break-words">
            {next.title}
          </span>
          <span className="mt-0.5 block text-sm text-soft">{next.sub}</span>
        </span>
        <Icon name="go" size={20} />
      </a>
      <Button asChild variant="link">
        <a href={addressOf({ at: "todo" })}>Enough for now</a>
      </Button>
    </div>
  )
}

/** Something was decided, and nobody hears of it for five minutes. */
export function DecidedPage({
  id,
  desk,
  isFresh,
}: {
  id: DecisionId
  desk: Desk
  /** False while the list may still be the one from before the decision. */
  isFresh: boolean
}) {
  const decision = desk.decided.find((each) => each.id === id)
  if (decision === undefined && !isFresh) {
    return (
      <DarkPage ground="pine">
        <p className="animate-late">Loading</p>
      </DarkPage>
    )
  }
  const [title, text] =
    decision === undefined
      ? ["It’s done", "The five minutes for taking it back are over."]
      : endingOf(decision, nameIn(desk.people, decision.about))
  return (
    <DarkPage ground="pine">
      <Tile icon="done" color="butter" className="mt-14 size-15 animate-pop" />
      <Title className="text-[38px]">{title}</Title>
      <Text className="text-[17px] text-white">{text}</Text>
      {decision !== undefined && <TakeBack decision={decision} className="text-butter" />}
      <Next desk={desk} />
    </DarkPage>
  )
}

/** Where the same question is asked again. */
const questionOf = ({ what, about }: WaitingDecision): Place => ({ at: what, id: about })

export function TakeBack({
  decision,
  className,
}: {
  decision: WaitingDecision
  className?: string
}) {
  const takeBack = useAtomSet(Moderation.mutation("TakeBack"), { mode: "promiseExit" })
  const { waiting, problem, decide } = useDecision()
  if (decision.until <= useNow()) return null
  return (
    <>
      <Button
        variant="link"
        className={cn("justify-start self-start no-underline", className)}
        disabled={waiting}
        onClick={() =>
          void decide(
            () => takeBack({ payload: { id: decision.id }, reactivityKeys: [QUEUE, LOG] }),
            () => goOnTo(questionOf(decision), "out"),
          )
        }
      >
        <Icon name="undo" size={20} />
        Undo, until {clockTime(decision.until)}
      </Button>
      <Problem text={problem} />
    </>
  )
}
