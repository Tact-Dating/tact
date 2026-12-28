import type { ReportedPage, UserId } from "@tact/api"
import type { CaseReport, CopiedDate, CopiedPage, ProfileCopy } from "@tact/api/moderation"
import { type ReactNode, useState } from "react"
import { addressOf } from "./address.ts"
import { File } from "./Files.tsx"
import { Button } from "./ui/button.tsx"
import { cn } from "./ui/cn.ts"
import { Heading, Label, Slip, Text } from "./ui/parts.tsx"
import {
  clockOf,
  dateStates,
  drinks,
  hopes,
  ideas,
  reasons,
  shortId,
  shortTime,
  tasteWords,
  timeOf,
} from "./words.ts"

type Copy = NonNullable<CaseReport["copy"]>

/** So many messages before the report show what it was about. The rest is one tap away. */
const LAST_MESSAGES = 8

/** What somebody saw when they reported, as it was then. */
export function Proof({
  report: { reason, note, reportedAt, from, copy },
  about,
  name,
}: {
  report: CaseReport
  about: UserId
  name: string
}) {
  return (
    <div className="flex flex-col gap-4">
      <Text>
        {reasons[reason]}. Reported {shortTime(reportedAt, Date.now())}, by person {shortId(from)}
      </Text>
      {copy === null ? (
        <Text>The copies of this report are deleted.</Text>
      ) : (
        <>
          {copy.page && <OpenPage copy={copy} page={copy.page} name={name} />}
          <Chat messages={copy.messages} about={about} name={name} />
        </>
      )}
      {note !== "" && <Slip className="whitespace-pre-wrap">Who reported wrote: “{note}”</Slip>}
      {copy !== null && (
        <>
          <Dates dates={copy.dates} nameOf={(id) => whoIs(id, about, name)} />
          <details>
            <summary className="flex min-h-11 cursor-pointer items-center text-[15px] font-medium underline underline-offset-4">
              The whole profile as it was then
            </summary>
            <div className="flex flex-col gap-4 pt-3">
              <Profile profile={copy.profile} />
              <div className="flex flex-wrap items-start gap-3">
                {copy.files.map((file) => (
                  <File small key={file.id} file={file} />
                ))}
              </div>
            </div>
          </details>
        </>
      )}
    </div>
  )
}

/** The photo or video that was open when someone reported. */
const fileOn = (open: ReportedPage) =>
  open.page === "details" ? null : open.page === "video" ? open.video : open.photo

function OpenPage({
  copy: { profile, files },
  page: { open, caption },
  name,
}: {
  copy: Copy
  page: CopiedPage
  name: string
}) {
  const id = fileOn(open)
  const file = files.find((each) => each.id === id)
  const title = {
    first: `The first page of ${name}’s profile`,
    photo: "This photo",
    video: `The profile video, at ${open.page === "video" ? clockOf(open.second) : ""}`,
    details: `The last page of ${name}’s profile`,
  }[open.page]
  return (
    <section className="flex flex-col gap-2.5">
      <Label className="text-ink">{title} was reported</Label>
      {file && <File file={file} second={open.page === "video" ? open.second : 0} />}
      {id !== null && !file && (
        <Text>It was gone from the profile before the report arrived, so there is no copy.</Text>
      )}
      {caption !== null && <Text>Caption just then: “{caption}”</Text>}
      {open.page === "first" && profile.details.line !== "" && (
        <Text className="text-ink">“{profile.details.line}”</Text>
      )}
      {open.page === "details" && <Facts details={profile.details} />}
    </section>
  )
}

export const Profile = ({ profile }: { profile: ProfileCopy }) => (
  <div className="flex flex-col gap-1">
    <Heading>
      {profile.name}
      {profile.age !== null && `, ${profile.age}`}
    </Heading>
    {profile.details.line !== "" && <Text className="text-ink">“{profile.details.line}”</Text>}
    <Facts details={profile.details} />
  </div>
)

/** What they picked about themselves. */
export function Facts({
  details: { hereFor, tastes = [], languages = [], drinking = null, height = null },
}: {
  details: ProfileCopy["details"]
}) {
  const facts = [
    hereFor && hopes[hereFor],
    height && `${height} cm`,
    languages.length > 0 && languages.map((each) => languageNames.of(each)).join(", "),
    drinking && drinks[drinking],
    tastes.length > 0 && `Likes: ${tastes.map((each) => tasteWords[each]).join(", ")}`,
  ].filter(Boolean)
  return facts.length > 0 && <Text className="text-sm">{facts.join(" · ")}</Text>
}
const languageNames = new Intl.DisplayNames("en", { type: "language" })

const whoIs = (id: UserId, about: UserId, name: string) => (id === about ? name : "Who reported")

function Chat({
  messages,
  about,
  name,
}: {
  messages: Copy["messages"]
  about: UserId
  name: string
}) {
  const [isWhole, setIsWhole] = useState(false)
  if (messages.length === 0) {
    return (
      <Text>
        There was no chat, or nothing in it. If it ended just before the report,{" "}
        <a href={addressOf({ at: "kept", id: about })} className="underline underline-offset-4">
          look for an old copy
        </a>
        .
      </Text>
    )
  }
  const shown = isWhole ? messages : messages.slice(-LAST_MESSAGES)
  return (
    <section className="flex flex-col gap-2.5">
      {shown.length < messages.length && (
        <Button variant="link" className="self-start" onClick={() => setIsWhole(true)}>
          Show all {messages.length} messages
        </Button>
      )}
      <ol className="flex flex-col gap-2.5">
        {shown.map(({ id, from, sentAt, photo, clip, text }) => (
          <Bubble key={id} isAbout={from === about} who={whoIs(from, about, name)} sentAt={sentAt}>
            {photo && <File file={{ ...photo, isVideo: false }} />}
            {clip?.kind === "circle" && <File file={{ ...clip, isVideo: true }} />}
            {clip?.kind === "voice" && (
              <>
                {/* biome-ignore lint/a11y/useMediaCaption: the words stand under it */}
                <audio controls preload="none" src={clip.path} className="max-w-full" />
                <span>{saidIn(clip.words ?? null)}</span>
              </>
            )}
            {text !== "" && <span className="whitespace-pre-wrap">{text}</span>}
          </Bubble>
        ))}
      </ol>
    </section>
  )
}

export const saidIn = (words: string | null) =>
  words === null ? "The phone didn’t write down what was said." : `“${words}”`

/** One message, on the side and in the color of whoever sent it. */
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
      "flex max-w-[88%] flex-col gap-1 rounded-md px-3.5 py-2 text-base leading-snug break-words",
      isAbout ? "self-start bg-peach" : "self-end bg-mint",
    )}
  >
    {children}
    <span className="text-[13px]">
      {who}, {shortTime(sentAt, Date.now())}
    </span>
  </li>
)

/** They may have met, and the place is in their own words. */
export function Dates({
  dates,
  nameOf,
}: {
  dates: ReadonlyArray<CopiedDate>
  nameOf: (id: UserId) => string
}) {
  if (dates.length === 0) return null
  return (
    <section className="flex flex-col gap-1">
      <Label>Dates they asked for</Label>
      <ul className="flex flex-col divide-y divide-line text-[15px]">
        {dates.map(({ askedBy, askedAt, startsAt, times, idea, place, state, endedBy }) => (
          <li key={askedAt} className="flex flex-col gap-0.5 py-2.5">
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
            <span className="text-sm text-soft">
              Asked by {nameOf(askedBy)}, {timeOf(askedAt)}. {dateStates[state]}
              {endedBy !== null && ` by ${nameOf(endedBy)}`}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}
