import type { Case, PastDecision } from "@tact/api/moderation"
import type { ReactNode } from "react"
import { addressOf } from "./address.ts"
import { type About, openReports } from "./CasePage.tsx"
import { File } from "./Files.tsx"
import { saysOf } from "./MissedPage.tsx"
import { Facts, Proof } from "./Proof.tsx"
import { cn } from "./ui/cn.ts"
import { Heading, Label, Line, Lines, Page, Text, Tile, Title, Top } from "./ui/parts.tsx"
import { appealReasons, dayOf, measures, reasons, rules, timeOf } from "./words.ts"

/** All that we have about one person, in one line of time. */
export function Everything({ its, name }: About) {
  const { about, now, decisions } = its
  const age = now?.profile.age ?? its.reports[0]?.copy?.profile.age ?? null
  const place = { at: "case", id: about } as const
  return (
    <Page className="pb-8">
      <Top back={openReports(its).length > 0 ? addressOf(place) : addressOf({ at: "find" })} />
      <Title>{age === null ? name : `${name}, ${age}`}</Title>
      {now === null ? (
        <Text className="text-base">The account is deleted.</Text>
      ) : (
        <>
          {now.profile.details.line !== "" && <Text>“{now.profile.details.line}”</Text>}
          <div className="flex flex-wrap items-start gap-3">
            {now.files.map((file) => (
              <File small key={file.id} file={file} />
            ))}
          </div>
          <Facts details={now.profile.details} />
          <Text className="text-sm">
            {[
              now.closed && "The account is closed",
              now.faceCheck === "passed"
                ? "Face check passed"
                : now.faceCheck === "neededAgain"
                  ? "Has to pass a new face check"
                  : "No face check",
            ]
              .filter(Boolean)
              .join(" · ")}
          </Text>
        </>
      )}
      <section>
        <Label>What do you need?</Label>
        <Lines aria-label="What do you need?">
          {openReports(its).length > 0 && (
            <Line
              href={addressOf(place)}
              title="Answer the report"
              sub="It still waits"
              left={<Tile icon="todo" />}
            />
          )}
          {now !== null && now.files.length > 0 && (
            <Line
              href={addressOf({ ...place, step: "photos" })}
              title="Take down a photo or the video"
              left={<Tile icon="cross" color="brick" />}
            />
          )}
          {decisions.some(({ canAppeal }) => canAppeal) && (
            <Line
              href={addressOf({ ...place, step: "email" })}
              title={`${name} writes that we were wrong`}
              sub="Write down an appeal that came by email"
              left={<Tile icon="mail" />}
            />
          )}
          <Line
            href={addressOf({ at: "kept", id: about })}
            title="Look at old chats and a deleted profile"
            sub="Locked. Needs a reason"
            left={<Tile icon="lock" color="night" />}
          />
        </Lines>
      </section>
      <section className="flex flex-col gap-3">
        <Label>What happened</Label>
        <Timeline its={its} name={name} />
      </section>
    </Page>
  )
}

interface Event {
  readonly key: string
  readonly at: number
  readonly title: string
  readonly sub?: string | undefined
  readonly isReport?: boolean
  readonly more?: ReactNode
}

const answerOf = ({ appeal }: PastDecision) => {
  if (appeal === null) return undefined
  const said = `“${appeal.note || appealReasons[appeal.reason]}”`
  if (appeal.reversed === null) return `Asks for another look: ${said}`
  return `${appeal.reversed ? "Taken back" : "It stayed"} after another look by ${appeal.answeredBy}. ${said}`
}

const eventsOf = ({ about, reports, decisions, missed, now }: Case, name: string) => {
  const events: ReadonlyArray<Event> = [
    ...reports.map((report) => ({
      key: report.id,
      at: report.reportedAt,
      title: `Reported: ${reasons[report.reason]}`,
      sub: report.closedAt === null ? "Not answered yet" : `Answered ${dayOf(report.closedAt)}`,
      isReport: true,
      more: <Proof report={report} about={about} name={name} />,
    })),
    ...decisions.map((decision) => ({
      key: decision.id,
      at: decision.decidedAt,
      title: `${measures[decision.measure]}: ${rules[decision.rule]}`,
      sub: [`By ${decision.decidedBy}`, decision.note && `“${decision.note}”`, answerOf(decision)]
        .filter(Boolean)
        .join(". "),
    })),
    ...missed.map((date) => ({
      key: date.date,
      at: date.saidAt,
      title: "Somebody waited for a date",
      sub: [
        date.answer === null ? "No answer yet" : `${name} says: ${saysOf(date.answer)}`,
        date.counts !== null && (date.counts ? "It counts" : "It doesn’t count"),
      ]
        .filter(Boolean)
        .join(". "),
    })),
    ...(now === null ? [] : [{ key: "joined", at: now.since, title: "Joined Tact" }]),
  ]
  return events.toSorted((a, b) => b.at - a.at)
}

export function Timeline({
  its,
  name,
  only,
}: {
  its: Case
  name: string
  /** Only what was decided about photos. */
  only?: "photos"
}) {
  const photos = its.decisions.filter(({ measure }) => measure === "photo")
  const events = eventsOf(
    only === undefined ? its : { ...its, reports: [], missed: [], now: null, decisions: photos },
    name,
  )
  return (
    <ol className="flex flex-col">
      {events.map(({ key, at, title, sub, isReport = false, more }, index) => (
        <li key={key} className="flex gap-3.5">
          <span aria-hidden="true" className="flex w-3 shrink-0 flex-col items-center">
            <span className={cn("mt-1.5 size-3 rounded-full", isReport ? "bg-brick" : "bg-pine")} />
            {index < events.length - 1 && <span className="w-0.5 flex-1 bg-line" />}
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-0.5 pb-5">
            <span className="text-sm text-soft">{timeOf(at)}</span>
            <Heading className="text-[19px]">{title}</Heading>
            {sub !== undefined && <Text>{sub}</Text>}
            {more !== undefined && (
              <details>
                <summary className="flex min-h-11 cursor-pointer items-center text-[15px] font-medium underline underline-offset-4">
                  See it
                </summary>
                <div className="pt-2">{more}</div>
              </details>
            )}
          </div>
        </li>
      ))}
    </ol>
  )
}
