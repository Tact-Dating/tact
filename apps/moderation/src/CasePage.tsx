import { useAtomRefresh, useAtomSet, useAtomValue } from "@effect/atom-react"
import type { ReportReason, UserId } from "@tact/api"
import type { Case, CaseReport, WaitingDecision } from "@tact/api/moderation"
import { type ReactNode, useMemo, useState } from "react"
import { AppealPage } from "./AppealPage.tsx"
import { addressOf, type CaseStep, goOnTo, goTo } from "./address.ts"
import { type Desk, LOG, Moderation, QUEUE } from "./api.ts"
import { CaseReads } from "./CaseReads.tsx"
import { EmailAppeal } from "./EmailAppeal.tsx"
import { Everything, Timeline } from "./Everything.tsx"
import { File } from "./Files.tsx"
import { decidedOf } from "./history.ts"
import { Loaded } from "./Loaded.tsx"
import { LockButton } from "./LockedPage.tsx"
import { MissedPage } from "./MissedPage.tsx"
import { TakeBack } from "./Next.tsx"
import { newDecisionId } from "./newDecisionId.ts"
import { WhyDown } from "./PhotoPage.tsx"
import { Proof } from "./Proof.tsx"
import { caseTitle, questionsOf, worstOf } from "./questions.ts"
import { Button } from "./ui/button.tsx"
import { cn } from "./ui/cn.ts"
import {
  Face,
  Foot,
  Heading,
  Key,
  Label,
  Line,
  Lines,
  Page,
  Problem,
  Slip,
  Text,
  Tile,
  Title,
  Top,
  Two,
} from "./ui/parts.tsx"
import { useDecision } from "./useDecision.ts"
import { useKeys } from "./useKeys.ts"
import { dayOf, measures } from "./words.ts"

export type AboutPlace =
  | { readonly at: "case"; readonly id: UserId; readonly step?: CaseStep }
  | { readonly at: "missed" | "appeal"; readonly id: UserId; readonly step?: "reads" }

/** What every page about one person starts from. */
export interface About {
  readonly its: Case
  /** The name, or something that fits into a sentence without one. */
  readonly name: string
  readonly desk: Desk
}

/** All questions about one person. The case stays loaded in between, as each opening is logged. */
export function AboutPage({ place, desk }: { place: AboutPlace; desk: Desk }) {
  const { id } = place
  const atom = useMemo(() => Moderation.query("OpenCase", { about: id }), [id])
  const result = useAtomValue(atom)
  const refresh = useAtomRefresh(atom)
  return (
    <Loaded result={result} onRetry={refresh}>
      {(its) => <Steps place={place} about={{ its, name: nameOf(its), desk }} />}
    </Loaded>
  )
}

const nameOf = ({ now, reports }: Case) =>
  now?.profile.name ||
  reports.find(({ copy }) => copy !== null)?.copy?.profile.name ||
  "this person"

export const openReports = ({ reports }: Case) =>
  reports.filter(({ closedAt }) => closedAt === null)

export const reasonsOf = (reports: ReadonlyArray<CaseReport>): ReadonlyArray<ReportReason> =>
  reports.map(({ reason }) => reason)

function Steps({ place, about }: { place: AboutPlace; about: About }) {
  const { its, desk } = about
  // Whoever has answered already sees that, and can still take it back.
  const answered = desk.decided.find((each) => each.about === its.about && each.what === place.at)
  if (its.locked) return <LockedAway {...about} />
  if (answered !== undefined) return <Answered {...about} decision={answered} />
  if (place.at === "missed") return <MissedPage {...about} step={place.step} />
  if (place.at === "appeal") return <AppealPage {...about} step={place.step} />
  const hasOpen = openReports(its).length > 0
  switch (place.step) {
    case "email":
      return <EmailAppeal {...about} />
    case "photos":
      return <Photos {...about} />
    case "choose":
      if (hasOpen) return <Choose {...about} />
      break
    case "sexual":
      if (hasOpen) return <Sexual {...about} />
      break
    case "warning":
    case "faceCheck":
    case "closed":
      if (hasOpen) return <CaseReads key={place.step} {...about} measure={place.step} />
      break
    case undefined:
      if (hasOpen) return <WhatHappened {...about} />
      break
  }
  return <Everything {...about} />
}

const LockedAway = ({ its: { about }, name }: About) => (
  <Page>
    <Top back={addressOf({ at: "todo" })} />
    <Tile icon="lock" color="brick" className="size-14" />
    <Title>{name} is locked for the police</Title>
    <Text className="text-[17px]">Nothing of it is shown here, and none of it is deleted.</Text>
    <Button asChild className="self-start">
      <a href={addressOf({ at: "locked", id: about })}>What has to be done now</a>
    </Button>
  </Page>
)

const Answered = ({
  its: { about },
  name,
  desk,
  decision,
}: About & { decision: WaitingDecision }) => (
  <Page>
    <Top back={addressOf({ at: "todo" })} />
    <Title>{decidedOf(decision, name)}</Title>
    <Text className="text-[17px]">
      {decision.by === desk.moderator ? "You" : decision.by} decided this a moment ago. Nobody hears
      of it before the time for undoing is over.
    </Text>
    <TakeBack decision={decision} />
    <Button asChild variant="line" className="self-start">
      <a href={addressOf({ at: "case", id: about, step: "all" })}>Everything about {name}</a>
    </Button>
  </Page>
)

/** Whom a question is about. It leads to all that is known. */
export const Who = ({ its, name, desk, sub }: About & { sub: string }) => {
  const age = its.now?.profile.age ?? its.reports[0]?.copy?.profile.age ?? null
  const known = desk.people.find(({ id }) => id === its.about)
  return (
    <Line
      className="border-t-0"
      href={addressOf({ at: "case", id: its.about, step: "all" })}
      title={age === null ? name : `${name}, ${age}`}
      sub={sub}
      left={
        <Face
          className="size-14"
          person={known ?? { id: its.about, name: its.now?.profile.name ?? "", photo: null }}
        />
      }
    />
  )
}

/** The last thing that matters about them, in one line. */
const beforeOf = ({ decisions, now }: Case) => {
  const [last] = decisions.filter(({ appeal }) => appeal?.reversed !== true)
  if (last !== undefined) return `${measures[last.measure]}, ${dayOf(last.decidedAt)}`
  return now === null ? "The account is deleted" : `Here since ${dayOf(now.since)}. Nothing before`
}

/** The proof comes first, and then the answer. */
function WhatHappened(about: About) {
  const { its, name, desk } = about
  const open = openReports(its)
  const [picked, setPicked] = useState(0)
  const report = open[picked] ?? open[0]
  const place = { at: "case", id: its.about } as const
  const isYoung = reasonsOf(open).includes("under18")
  const nothing = useNothingWrong(about)
  const goes = (step: CaseStep) => () => goTo({ ...place, step })
  useKeys(
    isYoung
      ? [nothing.send, goes("sexual")]
      : [nothing.send, goes("warning"), goes("faceCheck"), goes("photos"), goes("closed")],
  )
  const questions = questionsOf(desk, Date.now())
  const at = questions.findIndex(({ to }) => to.at === "case" && to.id === its.about)
  return (
    <div className="lg:grid lg:min-h-dvh lg:grid-cols-[minmax(0,1fr)_340px]">
      <Page className="max-w-[680px]">
        <Top back={addressOf({ at: "todo" })}>{at >= 0 && `${at + 1} of ${questions.length}`}</Top>
        <Title>{caseTitle(name, reasonsOf(open))}</Title>
        <div className="lg:hidden">
          <Who {...about} sub={beforeOf(its)} />
        </div>
        {open.length > 1 && (
          <div className="flex overflow-x-auto border-b border-line">
            {open.map(({ id }, index) => (
              <button
                key={id}
                type="button"
                aria-pressed={index === picked}
                onClick={() => setPicked(index)}
                className={cn(
                  "min-h-11 flex-1 cursor-pointer border-b-[3px] border-transparent px-2 text-[15px] font-semibold whitespace-nowrap",
                  index === picked && "border-pine",
                )}
              >
                Report {index + 1}
              </button>
            ))}
          </div>
        )}
        {report && <Proof key={report.id} report={report} about={its.about} name={name} />}
        <div className="contents lg:hidden">
          <Foot>
            <Problem text={nothing.problem} />
            <Two>
              <Button variant="line" disabled={nothing.waiting} onClick={nothing.send}>
                {isYoung ? "No, an adult" : "Nothing wrong"}
              </Button>
              <Button asChild>
                <a href={addressOf({ ...place, step: isYoung ? "sexual" : "choose" })}>
                  {isYoung ? "Yes, or maybe" : "Do something"}
                </a>
              </Button>
            </Two>
          </Foot>
        </div>
      </Page>
      <aside className="hidden bg-paper px-7 py-8 lg:block">
        <div className="sticky top-8 flex flex-col gap-2.5">
          <Who {...about} sub={beforeOf(its)} />
          <Heading className="mt-4 mb-1 text-[25px]">
            {isYoung ? "What do you think?" : "What should happen?"}
          </Heading>
          <Problem text={nothing.problem} />
          <Button
            variant="line"
            className="justify-start"
            disabled={nothing.waiting}
            onClick={nothing.send}
          >
            <Key>{1}</Key>
            {isYoung ? "No, an adult" : "Nothing wrong"}
          </Button>
          {isYoung ? (
            <Button asChild className="justify-start">
              <a href={addressOf({ ...place, step: "sexual" })}>
                <Key>{2}</Key>
                Yes, or maybe
              </a>
            </Button>
          ) : (
            <SideChoices about={about} />
          )}
          <Warned {...about} />
        </div>
      </aside>
    </div>
  )
}

function SideChoices({ about: { its } }: { about: About }) {
  const place = { at: "case", id: its.about } as const
  const choice = (key: number, step: CaseStep, words: string, isLast = false) => (
    <Button asChild variant={isLast ? "danger" : "line"} className="justify-start">
      <a href={addressOf({ ...place, step })}>
        <Key>{key}</Key>
        {words}
      </a>
    </Button>
  )
  return (
    <>
      {choice(2, "warning", wasWarned(its) ? "Warn once more" : "Warn")}
      {choice(3, "faceCheck", "New face check")}
      {choice(4, "photos", "Take down a photo")}
      {choice(5, "closed", "Close the account", true)}
      <Button asChild variant="link" className="mt-3 justify-start self-start text-left text-brick">
        <a href={addressOf({ ...place, step: "sexual" })}>Something sexual with someone under 18</a>
      </Button>
    </>
  )
}

const useNothingWrong = ({ its }: About) => {
  const save = useAtomSet(Moderation.mutation("DecideCase"), { mode: "promiseExit" })
  const [id] = useState(() => newDecisionId(its.about))
  const { waiting, problem, decide } = useDecision()
  const open = openReports(its)
  const send = () =>
    void decide(
      () =>
        save({
          payload: {
            id,
            about: its.about,
            reports: open.map((report) => report.id),
            measure: null,
            rule: worstOf(reasonsOf(open)),
            note: "",
          },
          reactivityKeys: [QUEUE, LOG],
        }),
      () => goOnTo({ at: "decided", id }),
    )
  return { waiting, problem, send }
}

const warnings = ({ decisions }: Case) =>
  decisions.filter(({ measure, appeal }) => measure === "warning" && appeal?.reversed !== true)
const wasWarned = (its: Case) => warnings(its).length > 0

const Warned = ({ its, name }: About) => {
  const [last] = warnings(its)
  return (
    last !== undefined && (
      <Slip className="px-0 lg:px-0">
        {name} was warned on {dayOf(last.decidedAt)}, and read then that we can close the account if
        it happens again.
      </Slip>
    )
  )
}

/** Each line says what it means for the person. */
function Choose(about: About) {
  const { its, name } = about
  const to = (step: CaseStep) => addressOf({ at: "case", id: its.about, step })
  return (
    <Page className="pb-8">
      <Top back={addressOf({ at: "case", id: its.about })} />
      <Title>What should happen to {name}?</Title>
      {wasWarned(its) && (
        <div className="rounded-md bg-paper px-4">
          <Warned {...about} />
        </div>
      )}
      <Lines aria-label="What can happen">
        <Line
          danger
          href={to("closed")}
          title="Close the account"
          sub={`Nobody sees ${name} any more, and the same number can’t open a new account`}
        />
        <Line
          href={to("warning")}
          title={wasWarned(its) ? "Warn once more" : "Warn"}
          sub={`${name} reads it when opening the app`}
        />
        <Line
          href={to("faceCheck")}
          title="Ask for a new face check"
          sub="Hidden until it’s passed. For photos that seem to show someone else"
        />
        <Line
          href={to("photos")}
          title="Take down a photo or the video"
          sub="Everything else stays. You pick which one"
        />
      </Lines>
      <Lines aria-label="For the police" className="mt-4">
        <Line
          danger
          href={to("sexual")}
          title="Something sexual with someone under 18"
          sub="Closes the account and locks everything for the police"
        />
      </Lines>
    </Page>
  )
}

/** Asked before an account of somebody who may be too young is closed. */
function Sexual(about: About) {
  const { its, name } = about
  const files = its.now?.files ?? []
  const isYoung = reasonsOf(openReports(its)).includes("under18")
  return (
    <Page>
      <Top back={addressOf({ at: "case", id: its.about })} />
      <Title>Is anything sexual with someone under 18 in the photos or the chat?</Title>
      <Text className="text-[17px] text-ink">
        If so, the police need it as it is. We must keep everything, and nobody here may look at it
        again.
      </Text>
      {files.length > 0 && (
        <>
          <Label className="mt-2">What {name} has on the profile</Label>
          <div className="flex flex-wrap items-start gap-3">
            {files.map((file) => (
              <File key={file.id} file={file} />
            ))}
          </div>
        </>
      )}
      <Foot>
        <Button asChild>
          <a href={addressOf({ at: "case", id: its.about, step: isYoung ? "closed" : "choose" })}>
            No, nothing sexual
          </a>
        </Button>
        <LockButton about={its.about}>Yes, or I’m not sure</LockButton>
        <Text>
          “Yes” closes and locks the account at once, and you then report it to the police.
        </Text>
      </Foot>
    </Page>
  )
}

/** The files on the profile, to take one down. The reports still wait afterwards. */
function Photos({ its, name }: About) {
  const [picked, setPicked] = useState<string | null>(null)
  /** The case was loaded before that, and loading it again would be one more opening. */
  const [gone, setGone] = useState<ReadonlyArray<string>>([])
  const files = its.now?.files ?? []
  const file = files.find(({ id }) => id === picked)
  const hasOpen = openReports(its).length > 0
  const back: ReactNode = <Top back={addressOf({ at: "case", id: its.about })} />
  if (file !== undefined) {
    return (
      <Page>
        {back}
        <File startsClear file={file} />
        <WhyDown
          about={its.about}
          file={file}
          isInChat={false}
          isLast={false}
          onDecided={() => {
            setGone([...gone, file.id])
            setPicked(null)
          }}
        />
        <Button variant="link" className="self-start" onClick={() => setPicked(null)}>
          Pick another one
        </Button>
      </Page>
    )
  }
  return (
    <Page className="pb-8">
      {back}
      <Title>Which one has to go?</Title>
      {files.length === 0 && <Text>There are no photos on the profile of {name}.</Text>}
      <div className="flex flex-wrap items-start gap-5">
        {files.map((each) => (
          <div key={each.id} className="flex flex-col items-start gap-1">
            <File file={gone.includes(each.id) ? { ...each, state: "refused" } : each} />
            {each.state !== "refused" && !gone.includes(each.id) && (
              <Button variant="link" onClick={() => setPicked(each.id)}>
                Take this one down
              </Button>
            )}
          </div>
        ))}
      </div>
      {gone.length > 0 && hasOpen && (
        <Slip>
          It’s taken down. The report still waits for an answer, so decide whether something else
          has to happen.
          <Button asChild className="self-start">
            <a href={addressOf({ at: "case", id: its.about })}>Back to the report</a>
          </Button>
        </Slip>
      )}
      <Timeline its={its} name={name} only="photos" />
    </Page>
  )
}
