import { useAtomRefresh, useAtomSet, useAtomValue } from "@effect/atom-react"
import type { PhotoId, ReportReason, UserId } from "@tact/api"
import type { AiOpinion, PersonVerdict, ShownFile, WaitingPhoto } from "@tact/api/moderation"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useMemo, useState } from "react"
import { addressOf, goOnTo, type Place } from "./address.ts"
import { COMPARISON, comparisonAtom, type Desk, LOG, Moderation, QUEUE } from "./api.ts"
import { File } from "./Files.tsx"
import { Loaded } from "./Loaded.tsx"
import { LockButton } from "./LockedPage.tsx"
import { Next } from "./Next.tsx"
import { newDecisionId } from "./newDecisionId.ts"
import { usePhotoTally } from "./photoTally.ts"
import { photosInOrder } from "./questions.ts"
import { Button } from "./ui/button.tsx"
import { cn } from "./ui/cn.ts"
import { Icon, type IconName } from "./ui/icons.tsx"
import {
  Chip,
  DarkPage,
  Foot,
  Heading,
  Key,
  Page,
  Problem,
  Text,
  Tile,
  Title,
  Top,
} from "./ui/parts.tsx"
import { useDecision } from "./useDecision.ts"
import { useKeys } from "./useKeys.ts"
import { clockTime, dayName } from "./words.ts"

type PhotoPlace = Extract<Place, { at: "photo" | "compare" }>

/** One new photo or video after the other, the one that is gone first at the front. */
export function WaitingPhotos({ place, desk }: { place: PhotoPlace; desk: Desk }) {
  const photos = photosInOrder(desk.queue.photos)
  const waits = photos.find((each) => each.id === place.id)
  return (
    <PhotoPage
      place={place}
      back={addressOf({ at: "todo" })}
      all={photos.map(({ id }) => id)}
      from={waits && whereFrom(waits)}
      appeal={waits?.appeal ?? null}
    />
  )
}

/** What the AI has decided already. Its answer comes only after the moderator's. */
export function PhotosToCompare({ place }: { place: PhotoPlace }) {
  const result = useAtomValue(comparisonAtom)
  const all = Option.getOrNull(AsyncResult.value(result))?.toCompare ?? []
  return (
    <PhotoPage
      place={place}
      back={addressOf({ at: "ai" })}
      all={all}
      from="Decided by the AI"
      appeal={null}
    />
  )
}

function PhotoPage({
  place,
  back,
  all,
  from,
  appeal,
}: {
  place: PhotoPlace
  back: string
  /** The ones to look at, in their order. */
  all: ReadonlyArray<PhotoId>
  from: string | undefined
  /** Set when its owner disagrees with the first answer. */
  appeal: WaitingPhoto["appeal"]
}) {
  const { at, id, step } = place
  const atom = useMemo(() => Moderation.query("OpenPhoto", { id }), [id])
  const result = useAtomValue(atom)
  const refresh = useAtomRefresh(atom)
  const { tally, add } = usePhotoTally()
  const done = tally.up + tally.down
  const count = `${done + 1} of ${done + Math.max(all.length, 1)}`
  const decided = (person: PersonVerdict, ai: AiOpinion | null) => {
    add(person, ai)
    const next = all.find((each) => each !== id)
    goOnTo(next === undefined ? { at: "photos" } : { at, id: next })
  }
  return (
    <Loaded
      result={result}
      onRetry={refresh}
      // Between two photos the page stays dark.
      waiting={<DarkPage ground="ink">{null}</DarkPage>}
    >
      {({ about, file, isInChat }) =>
        step === "why" ? (
          <Page>
            <Top back={addressOf({ at, id })}>{count}</Top>
            <WhyDown
              about={about}
              file={file}
              isInChat={isInChat}
              isLast={appeal !== null}
              onDecided={decided}
            />
          </Page>
        ) : (
          <DarkPage key={id} ground="ink">
            <Top back={back}>
              <span className="block">{count}</span>
              {from && <span className="block">{from}</span>}
            </Top>
            {/* A page that is only a picture still needs a name. */}
            <Title className="sr-only">{file.isVideo ? "A video" : "A photo"} to look at</Title>
            <LookAndJudge
              about={about}
              file={file}
              says={appeal?.note ?? ""}
              onDecided={decided}
              whyDown={addressOf({ at, id, step: "why" })}
            />
          </DarkPage>
        )
      }
    </Loaded>
  )
}

const whereFrom = ({ chat, state, appeal }: WaitingPhoto) => {
  if (chat?.endsAt != null) {
    const day = dayName(chat.endsAt, Date.now())
    return `From a chat that ends ${day === "Today" ? "" : "tomorrow "}at ${clockTime(chat.endsAt)}`
  }
  if (chat !== null) return "From a chat"
  if (appeal !== null) return `${appeal.refusedBy} took it down. This answer is final`
  return state === "asked" ? "Its owner wants a person to look" : "From a profile"
}

type Decided = (person: PersonVerdict, ai: AiOpinion | null) => void

const useVerdict = (about: UserId, file: ShownFile, onDecided: Decided) => {
  const save = useAtomSet(Moderation.mutation("DecidePhoto"), { mode: "promiseExit" })
  const [decision] = useState(() => newDecisionId(about))
  const { waiting, problem, decide } = useDecision()
  const choose = (state: PersonVerdict, rule: ReportReason = "other") =>
    void decide(
      () =>
        save({
          payload: { decision, id: file.id, state, rule, note: "" },
          reactivityKeys: [QUEUE, LOG, COMPARISON],
        }),
      (ai) => onDecided(state, ai),
    )
  return { waiting, problem, choose }
}

function LookAndJudge({
  about,
  file,
  says,
  onDecided,
  whyDown,
}: {
  about: UserId
  file: ShownFile
  /** Why its owner thinks that it's fine. Empty when they didn't say. */
  says: string
  onDecided: Decided
  whyDown: string
}) {
  const { waiting, problem, choose } = useVerdict(about, file, onDecided)
  // Nobody may let a photo through before they can see it.
  const [isSeen, setIsSeen] = useState(false)
  const answerWith = (state: PersonVerdict) => isSeen && choose(state)
  useKeys([
    () => answerWith("shown"),
    () => answerWith("blurred"),
    () => {
      location.hash = whyDown
    },
  ])
  const look = "min-h-20 flex-col gap-1.5 lg:min-h-13 lg:flex-row"
  const answer = (icon: IconName, words: string, key: number) => (
    <>
      <Key>{key}</Key>
      <Icon name={icon} />
      {words}
    </>
  )
  return (
    <>
      <div className="flex flex-1 animate-fade items-center justify-center">
        <File
          large
          file={{ ...file, state: "shown" }}
          startsClear
          onLoaded={() => setIsSeen(true)}
        />
      </div>
      <div className="-mx-2 flex flex-col gap-3">
        {says !== "" && (
          <Text className="text-[17px] text-white">
            They say: <strong>“{says}”</strong>
          </Text>
        )}
        <Problem text={problem} />
        <div className="grid grid-cols-3 gap-2">
          <Button
            variant="butter"
            className={look}
            disabled={waiting || !isSeen}
            onClick={() => choose("shown")}
          >
            {answer("done", "Fine", 1)}
          </Button>
          <Button
            variant="line"
            className={cn(look, "shadow-none")}
            disabled={waiting || !isSeen}
            onClick={() => choose("blurred")}
          >
            {answer("blur", "Blur it", 2)}
          </Button>
          <Button asChild variant="danger" className={look}>
            <a href={whyDown}>{answer("cross", "Take down", 3)}</a>
          </Button>
        </div>
      </div>
    </>
  )
}

const wrongs: ReadonlyArray<readonly [ReportReason, string]> = [
  ["sexual", "Nudity or sex"],
  ["fake", "Someone else"],
  ["threats", "Insults or threats"],
  ["money", "Advertising"],
  ["other", "Something else"],
]

/** What is wrong with it, and the one question that changes everything. */
export function WhyDown({
  about,
  file,
  isInChat,
  isLast,
  onDecided,
}: {
  about: UserId
  file: ShownFile
  isInChat: boolean
  /** They have used their one appeal. */
  isLast: boolean
  onDecided: Decided
}) {
  const [rule, setRule] = useState<ReportReason | null>(null)
  const [isYoung, setIsYoung] = useState<boolean | null>(null)
  const { waiting, problem, choose } = useVerdict(about, file, onDecided)
  const what = file.isVideo ? "video" : "photo"
  return (
    <>
      <Title>What’s wrong with it?</Title>
      <div className="flex flex-wrap gap-2">
        {wrongs.map(([each, words]) => (
          <Chip key={each} on={rule === each} onClick={() => setRule(each)}>
            {words}
          </Chip>
        ))}
      </div>
      <Text>They read which rule it was about.</Text>
      <hr className="border-line" />
      <Heading className="text-[25px]">Could anyone in it be under 18?</Heading>
      <div className="flex flex-wrap gap-2">
        <Chip on={isYoung === false} className="flex-1" onClick={() => setIsYoung(false)}>
          No
        </Chip>
        <Chip on={isYoung === true} className="flex-1" onClick={() => setIsYoung(true)}>
          Yes, or I’m not sure
        </Chip>
      </div>
      {isYoung === true && rule === "sexual" && (
        <Foot comes>
          <LockButton about={about}>Lock it for the police</LockButton>
          <Text>
            It’s not deleted. The account closes, nobody can see it any more, and you report it.
          </Text>
        </Foot>
      )}
      {rule !== null && (isYoung === false || (isYoung === true && rule !== "sexual")) && (
        <Foot comes>
          <Problem text={problem} />
          <Button variant="danger" disabled={waiting} onClick={() => choose("refused", rule)}>
            {isInChat ? `Delete the ${what}` : `Take the ${what} down`}
          </Button>
          <Text>
            {isInChat
              ? "It’s from a chat, so it’s gone at once and there’s no undo."
              : isLast
                ? "This answer is final. They can’t ask again."
                : "Nobody else sees it any more. They can disagree once."}
          </Text>
        </Foot>
      )}
    </>
  )
}

/** After the last one. Only now it says what the AI thought, so that it can't sway anyone. */
export function PhotosDone({ desk }: { desk: Desk }) {
  const { up, down, compared, agreed } = usePhotoTally().tally
  const all = up + down
  return (
    <DarkPage ground="pine">
      <Tile icon="done" color="butter" className="mt-14 size-15 animate-pop" />
      <Title className="text-[38px]">{all > 1 ? `All ${all} are done` : "No photos left"}</Title>
      {all > 0 && (
        <Text className="text-[17px] text-white">
          {[up > 0 && `${up} can be seen now`, down > 0 && `${down} taken down`]
            .filter(Boolean)
            .join(", ")}
          .
        </Text>
      )}
      {compared > 0 && (
        <a
          href={addressOf({ at: "ai" })}
          className="flex items-center gap-3.5 rounded-md bg-white/12 p-4"
        >
          <span className="min-w-0 flex-1">
            <span className="block font-serif text-[22px] leading-tight">
              The AI agreed on {agreed} of {compared}
            </span>
            <span className="mt-1 block text-sm">See where you two differ</span>
          </span>
          <Icon name="go" size={20} />
        </a>
      )}
      <Next desk={desk} />
    </DarkPage>
  )
}
