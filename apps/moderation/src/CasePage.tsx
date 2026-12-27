import { useAtomRefresh, useAtomSet, useAtomValue } from "@effect/atom-react"
import type { Measure, ReportedPage, ReportReason, UserId } from "@tact/api"
import type { Case, CaseReport, CopiedPage, PastDecision, ProfileCopy } from "@tact/api/moderation"
import { type ReactNode, useMemo, useState } from "react"
import { addressOf } from "./address.ts"
import { LOG, Moderation, QUEUE } from "./api.ts"
import { WriteDownAppeal } from "./EmailAppeal.tsx"
import { File } from "./Files.tsx"
import { Loaded } from "./Loaded.tsx"
import { LOCKED_STEPS, LockMaterial } from "./LockMaterial.tsx"
import { MissedDates } from "./MissedDates.tsx"
import { newDecisionId } from "./newDecisionId.ts"
import { DecideFile } from "./PhotoPage.tsx"
import { RuleAndNote } from "./RuleAndNote.tsx"
import { Button } from "./ui/button.tsx"
import { cn } from "./ui/cn.ts"
import { Confirm } from "./ui/confirm.tsx"
import { Badge, Card, CardTitle, Problem } from "./ui/parts.tsx"
import { useDecision } from "./useDecision.ts"
import {
  appealReasons,
  clockOf,
  dateStates,
  dayOf,
  drinks,
  hopes,
  ideas,
  measures,
  reasons,
  rules,
  shortId,
  tasteWords,
  timeOf,
} from "./words.ts"

export function CasePage({ id }: { id: UserId }) {
  // Each opening is written into the log, so a decision doesn't load it again.
  const atom = useMemo(() => Moderation.query("OpenCase", { about: id }), [id])
  const result = useAtomValue(atom)
  const refresh = useAtomRefresh(atom)
  return (
    <Loaded result={result} onRetry={refresh}>
      {(its) => <CaseView its={its} />}
    </Loaded>
  )
}

function CaseView({ its }: { its: Case }) {
  const open = its.reports.filter(({ closedAt }) => closedAt === null)
  const appeals = its.decisions.filter(({ appeal }) => appeal?.reversed === null)
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[3fr_2fr]">
      <div className="flex flex-col gap-6">
        {its.locked ? <Locked /> : <Now its={its} />}
        <MissedDates about={its.about} missed={its.missed} />
        {its.reports.map((report, at) => (
          <Report key={report.id} report={report} about={its.about} isOpen={at < open.length} />
        ))}
      </div>
      <div className="flex flex-col gap-6 lg:sticky lg:top-6">
        {appeals.map((decision) => (
          <Appeal key={decision.id} decision={decision} isGone={its.now === null && !its.locked} />
        ))}
        {open.length > 0 && <Decide about={its.about} open={open} />}
        <Past decisions={its.decisions} />
        {!its.locked && its.reports.length > 0 && <LockMaterial about={its.about} />}
      </div>
    </div>
  )
}

const Locked = () => (
  <Card className="border-danger">
    <CardTitle>Locked for the police</CardTitle>
    <p className="text-sm">Nothing of the material is shown here, and none of it is deleted.</p>
    <ol className="flex list-decimal flex-col gap-2 pl-5 text-sm">
      {LOCKED_STEPS.map((step) => (
        <li key={step}>{step}</li>
      ))}
    </ol>
  </Card>
)

/** The photo or video that was open when someone reported. */
const fileOn = (open: ReportedPage) =>
  open.page === "details" ? null : open.page === "video" ? open.video : open.photo

function Now({ its: { about, now, reports } }: { its: Case }) {
  const [deciding, setDeciding] = useState<string | null>(null)
  if (now === null) {
    return (
      <Card>
        <CardTitle>Person {shortId(about)}</CardTitle>
        <p className="text-sm text-muted-foreground">This account is deleted.</p>
      </Card>
    )
  }
  const reported = reports.flatMap(({ copy }) => (copy?.page ? [fileOn(copy.page.open)] : []))
  const picked = now.files.find(({ id }) => id === deciding)
  return (
    <Card>
      <div className="flex flex-wrap items-center gap-2">
        <CardTitle className="mr-2">The profile now</CardTitle>
        <Badge>Here since {dayOf(now.since)}</Badge>
        {now.closed && <Badge urgent>Account closed</Badge>}
        <Badge>
          {now.faceCheck === "passed"
            ? "Face check passed"
            : now.faceCheck === "neededAgain"
              ? "New face check asked for"
              : "No face check"}
        </Badge>
      </div>
      <Profile profile={now.profile} />
      <div className="flex flex-wrap gap-4">
        {now.files.map((file) => (
          <div key={file.id} className="flex flex-col items-start gap-1">
            <File file={file} />
            <TimesReported times={reported.filter((id) => id === file.id).length} />
            <Button
              variant="link"
              className="px-0"
              size="small"
              aria-expanded={deciding === file.id}
              onClick={() => setDeciding(deciding === file.id ? null : file.id)}
            >
              Decide about this one
            </Button>
          </div>
        ))}
      </div>
      {picked && (
        <div className="flex flex-col gap-4 rounded-lg border border-border p-4">
          <DecideFile key={picked.id} about={about} file={picked} />
        </div>
      )}
    </Card>
  )
}

const TimesReported = ({ times }: { times: number }) =>
  times > 0 && <Badge urgent>{times === 1 ? "Open in 1 report" : `Open in ${times} reports`}</Badge>

const Profile = ({ profile }: { profile: ProfileCopy }) => (
  <div className="flex flex-col gap-1">
    <p className="font-medium">
      {profile.name}
      {profile.age !== null && `, ${profile.age}`}
    </p>
    {profile.details.line !== "" && <p className="text-sm break-words">{profile.details.line}</p>}
    <Facts details={profile.details} />
  </div>
)

/** What they picked about themselves. */
function Facts({
  details: { hereFor, tastes = [], languages = [], drinking = null, height = null },
}: {
  details: ProfileCopy["details"]
}) {
  const facts = [
    hereFor && `Here for: ${hopes[hereFor]}`,
    height && `${height} cm`,
    languages.length > 0 && `Speaks: ${languages.map((each) => each.toUpperCase()).join(", ")}`,
    drinking && drinks[drinking],
    tastes.length > 0 && `Likes: ${tastes.map((each) => tasteWords[each]).join(", ")}`,
  ].filter(Boolean)
  return facts.length > 0 && <p className="text-sm text-muted-foreground">{facts.join(". ")}.</p>
}

/** The page of the profile that was open when it was reported, as it was then. */
function OpenPage({
  copy: { profile, files },
  page: { open, caption },
}: {
  copy: NonNullable<CaseReport["copy"]>
  page: CopiedPage
}) {
  const id = fileOn(open)
  const file = files.find((each) => each.id === id)
  const title = {
    first: "They were on the first page",
    photo: "They were looking at this photo",
    video: `They were watching the video, at ${open.page === "video" ? clockOf(open.second) : ""}`,
    details: "They were on the last page",
  }[open.page]
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-gold p-4">
      <h3 className="text-sm font-medium">{title}</h3>
      {file && <File file={file} second={open.page === "video" ? open.second : 0} />}
      {id !== null && !file && (
        <p className="text-sm text-muted-foreground">
          It was gone from the profile before the report arrived, so there is no copy.
        </p>
      )}
      {caption !== null && <p className="text-sm break-words">Caption just then: “{caption}”</p>}
      {open.page === "first" && profile.details.line !== "" && (
        <p className="text-sm break-words">“{profile.details.line}”</p>
      )}
      {open.page === "details" && <Facts details={profile.details} />}
    </div>
  )
}

function Report({
  report: { reason, note, reportedAt, closedAt, from, copy },
  about,
  isOpen,
}: {
  report: CaseReport
  about: UserId
  isOpen: boolean
}) {
  return (
    <Card className={cn(!isOpen && "opacity-75")}>
      <div className="flex flex-wrap items-center gap-2">
        <CardTitle className="mr-2">{reasons[reason]}</CardTitle>
        <Badge>From person {shortId(from)}</Badge>
        <Badge>{timeOf(reportedAt)}</Badge>
        {closedAt !== null && <Badge>Closed {dayOf(closedAt)}</Badge>}
      </div>
      {note !== "" && <p className="text-sm break-words whitespace-pre-wrap">“{note}”</p>}
      {copy === null ? (
        <p className="text-sm text-muted-foreground">The copies are deleted.</p>
      ) : (
        <>
          {copy.page && <OpenPage copy={copy} page={copy.page} />}
          <details>
            <summary className="cursor-pointer text-sm underline underline-offset-4">
              The profile when it was reported
            </summary>
            <div className="flex flex-col gap-4 pt-4">
              <Profile profile={copy.profile} />
              <div className="flex flex-wrap gap-4">
                {copy.files.map((file) => (
                  <File key={file.id} file={file} />
                ))}
              </div>
            </div>
          </details>
          <Chat messages={copy.messages} about={about} />
          <Dates dates={copy.dates} nameOf={(id) => whoIs(id, about)} />
        </>
      )}
    </Card>
  )
}

function Chat({
  messages,
  about,
}: {
  messages: NonNullable<CaseReport["copy"]>["messages"]
  about: UserId
}) {
  if (messages.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        There was no chat, nothing in it, or it had ended before the report. If it ended just
        before,{" "}
        <a href={addressOf({ at: "kept", id: about })} className="underline underline-offset-4">
          look for a kept copy
        </a>
        .
      </p>
    )
  }
  return (
    <ol className="flex max-h-[32rem] flex-col gap-2 overflow-y-auto rounded-lg bg-background p-4">
      {messages.map((message) => {
        return (
          <Bubble
            key={message.id}
            isAbout={message.from === about}
            who={whoIs(message.from, about)}
            sentAt={message.sentAt}
          >
            {message.photo && <File file={{ ...message.photo, isVideo: false }} />}
            {message.clip?.kind === "circle" && <File file={{ ...message.clip, isVideo: true }} />}
            {message.clip?.kind === "voice" && (
              <>
                {/* biome-ignore lint/a11y/useMediaCaption: the words stand under it */}
                <audio controls preload="none" src={message.clip.path} className="max-w-full" />
                <span className="italic">
                  {message.clip.words ?? "The phone didn't write down what was said."}
                </span>
              </>
            )}
            {message.text !== "" && (
              <span className="break-words whitespace-pre-wrap">{message.text}</span>
            )}
          </Bubble>
        )
      })}
    </ol>
  )
}

/** One message, on the side of whoever sent it. */
export const Bubble = ({
  isAbout,
  who,
  sentAt,
  children,
}: {
  isAbout: boolean
  who: string
  sentAt: number
  children: ReactNode
}) => (
  <li
    className={cn(
      "flex max-w-[85%] flex-col gap-1 rounded-lg px-3 py-2 text-sm",
      isAbout ? "self-start bg-accent" : "self-end bg-muted",
    )}
  >
    <span className="text-xs opacity-75">
      {who}, {timeOf(sentAt)}
    </span>
    {children}
  </li>
)

const whoIs = (id: UserId, about: UserId) => (id === about ? "Reported person" : "Who reported")

/** They may have met, and the place is in their own words. */
export function Dates({
  dates,
  nameOf,
}: {
  dates: NonNullable<CaseReport["copy"]>["dates"]
  nameOf: (id: UserId) => string
}) {
  if (dates.length === 0) return null
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-medium">Dates they asked for</h3>
      <ul className="flex flex-col divide-y divide-border text-sm">
        {dates.map(({ askedBy, askedAt, startsAt, times, idea, place, state, endedBy }) => (
          <li key={askedAt} className="flex flex-col gap-1 py-2">
            <span className="break-words">
              {[
                // Until they agreed, each of them was only offered.
                ...(state === "agreed" || state === "cancelled" || times.length === 0
                  ? [startsAt]
                  : times
                ).map(timeOf),
                idea && ideas[idea],
                place,
              ]
                .filter(Boolean)
                .join(", ")}
            </span>
            <span className="text-muted-foreground">
              Asked by: {nameOf(askedBy)}, {timeOf(askedAt)}. {dateStates[state]}
              {endedBy !== null && ` by: ${nameOf(endedBy)}`}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

type Choice = Extract<Measure, "warning" | "faceCheck" | "closed"> | "nothing"

const choices: ReadonlyArray<readonly [Choice, string, string]> = [
  ["nothing", "Nothing was wrong", "They hear nothing about it."],
  ["warning", "Warn them", "They read the warning when they open the app."],
  [
    "faceCheck",
    "Ask for a new face check",
    "Nobody sees them, and their chats stop, until they pass.",
  ],
  ["closed", "Close the account", "Nobody sees them, and their logins can't open another account."],
]

/** Decides all open reports about someone at once. */
function Decide({ about, open }: { about: UserId; open: ReadonlyArray<CaseReport> }) {
  const save = useAtomSet(Moderation.mutation("DecideCase"), { mode: "promiseExit" })
  const [id] = useState(() => newDecisionId(about))
  const [choice, setChoice] = useState<Choice | null>(null)
  const [rule, setRule] = useState<ReportReason>(open[0]?.reason ?? "other")
  const [note, setNote] = useState("")
  const { waiting, problem, decide } = useDecision()
  const picked = choices.find(([each]) => each === choice)
  return (
    <Card>
      <CardTitle>
        {open.length === 1 ? "Decide the report" : `Decide ${open.length} reports`}
      </CardTitle>
      <fieldset className="flex flex-col gap-3">
        <legend className="sr-only">What should happen?</legend>
        {choices.map(([each, label, hint]) => (
          <label key={each} className="flex cursor-pointer items-start gap-3 text-sm">
            <input
              type="radio"
              name="measure"
              className="mt-1 shrink-0 accent-ring"
              checked={choice === each}
              onChange={() => setChoice(each)}
            />
            <span className="flex flex-col">
              <span className="font-medium">{label}</span>
              <span className="text-muted-foreground">{hint}</span>
            </span>
          </label>
        ))}
      </fieldset>
      {choice !== null && choice !== "nothing" && (
        <RuleAndNote rule={rule} note={note} onRule={setRule} onNote={setNote} />
      )}
      <Problem text={problem} />
      <Confirm
        trigger={
          <Button className="self-start" disabled={waiting || picked === undefined}>
            Decide
          </Button>
        }
        title={`${picked?.[1] ?? ""}?`}
        action="Decide"
        onConfirm={() =>
          choice !== null &&
          void decide(
            save({
              payload: {
                id,
                about,
                reports: open.map((report) => report.id),
                measure: choice === "nothing" ? null : choice,
                rule,
                note: choice === "nothing" ? "" : note,
              },
              reactivityKeys: [QUEUE, LOG],
            }),
          )
        }
      >
        <p>{picked?.[2]}</p>
        <p>Whoever reported them hears whether we did something, but not what.</p>
      </Confirm>
    </Card>
  )
}

function Appeal({ decision, isGone }: { decision: PastDecision; isGone: boolean }) {
  const answer = useAtomSet(Moderation.mutation("DecideAppeal"), { mode: "promiseExit" })
  const { waiting, problem, decide } = useDecision()
  const { id, appeal } = decision
  if (appeal === null) return null
  const send = (reversed: boolean) =>
    void decide(answer({ payload: { id, reversed }, reactivityKeys: [QUEUE, LOG] }))
  return (
    <Card className="border-gold">
      <CardTitle>They ask for another look</CardTitle>
      <p className="text-sm">
        {measures[decision.measure]}, decided by {decision.decidedBy} on {dayOf(decision.decidedAt)}
        . If that was you, let someone else answer, if you can.
      </p>
      <p className="text-sm">
        <span className="font-medium">{appealReasons[appeal.reason]}</span>
        {appeal.note !== "" && (
          <span className="block break-words whitespace-pre-wrap">“{appeal.note}”</span>
        )}
      </p>
      {isGone && (
        <p className="text-sm">
          They have no account any more, so the app can't tell them. Answer them by email too.
        </p>
      )}
      <Problem text={problem} />
      <div className="flex flex-wrap gap-2">
        <Confirm
          trigger={<Button disabled={waiting}>Take it back</Button>}
          title="Take the decision back?"
          action="Take it back"
          onConfirm={() => send(true)}
        >
          <p>
            {isGone
              ? "They can open a new account with their login again."
              : "The app says sorry, and everything is as it was before the decision."}
          </p>
        </Confirm>
        <Confirm
          trigger={
            <Button variant="outline" disabled={waiting}>
              Leave it as it is
            </Button>
          }
          title="Leave it as it is?"
          action="Leave it"
          onConfirm={() => send(false)}
        >
          <p>This is the last answer. They can't ask again.</p>
        </Confirm>
      </div>
    </Card>
  )
}

function Past({ decisions }: { decisions: ReadonlyArray<PastDecision> }) {
  if (decisions.length === 0) return null
  return (
    <Card>
      <CardTitle>Earlier decisions</CardTitle>
      <ul className="flex flex-col divide-y divide-border text-sm">
        {decisions.map((each) => (
          <li key={each.id} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
            <span className="font-medium">
              {measures[each.measure]}: {rules[each.rule]}
            </span>
            <span className="text-muted-foreground">
              {each.decidedBy}, {timeOf(each.decidedAt)}
            </span>
            {each.note !== "" && <span className="break-words">“{each.note}”</span>}
            {each.appeal && each.appeal.reversed !== null && (
              <span>
                {each.appeal.reversed ? "Taken back" : "Confirmed"} by {each.appeal.answeredBy}
              </span>
            )}
            {each.canAppeal && <WriteDownAppeal id={each.id} />}
          </li>
        ))}
      </ul>
    </Card>
  )
}
