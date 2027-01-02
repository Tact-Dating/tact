import { useAtomSet, useAtomValue } from "@effect/atom-react"
import type { ChatId, UserId } from "@tact/api"
import type {
  KeptChat,
  KeptProfile,
  OpenedKeptChat,
  OpenedKeptProfile,
  WhyKept,
} from "@tact/api/moderation"
import type { Exit } from "effect"
import { AsyncResult } from "effect/reactivity"
import { type ReactNode, useId, useState } from "react"
import { addressOf } from "./address.ts"
import { type Desk, HELD, LOG, Moderation, QUEUE } from "./api.ts"
import { File } from "./Files.tsx"
import { heldAtom } from "./HeldPage.tsx"
import { Bubble, Dates, saidIn } from "./Proof.tsx"
import { Button } from "./ui/button.tsx"
import { cn } from "./ui/cn.ts"
import type { IconName } from "./ui/icons.tsx"
import { Foot, Heading, Input, Page, Problem, Slip, Text, Tile, Title, Top } from "./ui/parts.tsx"
import { useDecision } from "./useDecision.ts"
import { dayOf, shortId, timeOf, whys } from "./words.ts"

/** The server refuses less. */
export const SHORTEST_REASON = 5

interface Reason {
  readonly why: WhyKept
  readonly because: string
}

interface Found {
  readonly about: UserId
  readonly profile: KeptProfile | null
  readonly chats: ReadonlyArray<KeptChat>
}

/** Old chats are private. The reason is given once, for all that is found with it. */
export function KeptPage({ id, desk }: { id: UserId | undefined; desk: Desk }) {
  const [answer, setAnswer] = useState<{
    readonly found: ReadonlyArray<Found>
    readonly reason: Reason
  } | null>(null)
  const name = desk.people.find((each) => each.id === id)?.name || null
  return answer === null ? (
    <WhyOpen id={id} name={name} onFound={(found, reason) => setAnswer({ found, reason })} />
  ) : (
    <OldChats {...answer} name={name} onBack={() => setAnswer(null)} />
  )
}

const choices: ReadonlyArray<
  readonly [WhyKept, string, string, IconName, "pine" | "night" | "brick", string]
> = [
  ["report", "A report", "By this person, or about them", "todo", "pine", "What was reported?"],
  ["order", "A letter", "From a court or a prosecutor", "mail", "night", "Number of the letter"],
  ["danger", "Someone’s life is in danger", "No letter needed", "clock", "brick", "What happened?"],
]

function WhyOpen({
  id,
  name,
  onFound,
}: {
  id: UserId | undefined
  name: string | null
  onFound: (found: ReadonlyArray<Found>, reason: Reason) => void
}) {
  const find = useAtomSet(Moderation.mutation("FindKept"), { mode: "promiseExit" })
  const whoField = useId()
  const reasonField = useId()
  const [who, setWho] = useState<string>(id ?? "")
  const [why, setWhy] = useState<WhyKept | null>(null)
  const [because, setBecause] = useState("")
  const { waiting, problem, decide } = useDecision()
  const picked = choices.find(([each]) => each === why)
  return (
    <Page>
      <Top back={addressOf(id === undefined ? { at: "find" } : { at: "case", id, step: "all" })} />
      <Title>
        {name === null ? "Why do you need the old chats?" : `Why do you need ${name}’s old chats?`}
      </Title>
      <Text>They are private. We promised to open them only for one of these:</Text>
      {id === undefined && (
        <label htmlFor={whoField} className="flex flex-col gap-1.5 text-sm text-soft">
          Whose? Phone number with country code, email address or id
          <Input
            id={whoField}
            value={who}
            autoComplete="off"
            onChange={(event) => setWho(event.target.value)}
          />
        </label>
      )}
      <fieldset className="flex flex-col gap-2">
        <legend className="sr-only">The reason</legend>
        {choices.map(([each, title, text, icon, color]) => (
          <label
            key={each}
            className={cn(
              "flex min-h-[72px] cursor-pointer items-center gap-3.5 rounded-md border-2 border-line px-3 has-focus-visible:outline-3 has-focus-visible:outline-night",
              why === each && "border-pine",
            )}
          >
            <input
              type="radio"
              name="why"
              className="sr-only"
              checked={why === each}
              onChange={() => setWhy(each)}
            />
            <Tile icon={icon} color={color} />
            <span className="flex flex-col">
              <span className="font-serif text-[21px] leading-[1.15]">{title}</span>
              <span className="text-sm text-soft">{text}</span>
            </span>
          </label>
        ))}
      </fieldset>
      {picked !== undefined && (
        <label htmlFor={reasonField} className="flex flex-col gap-1.5 text-sm text-soft">
          {picked[5]}
          <Input
            id={reasonField}
            value={because}
            maxLength={300}
            autoComplete="off"
            onChange={(event) => setBecause(event.target.value)}
          />
        </label>
      )}
      <Foot>
        <Problem text={problem} />
        <Button
          disabled={
            waiting ||
            why === null ||
            who.trim().length < 5 ||
            because.trim().length < SHORTEST_REASON
          }
          onClick={() => {
            if (why === null) return
            const reason = { why, because: because.trim() }
            void decide(
              () => find({ payload: { who, ...reason }, reactivityKeys: [LOG] }),
              (found) => onFound(found, reason),
            )
          }}
        >
          Look for them
        </Button>
        <Text className="text-sm">
          Your name and the reason are written down, and can’t be changed later.
        </Text>
      </Foot>
    </Page>
  )
}

/** Whether a copy is kept longer. The list of these knows it better than what was found before. */
const useIsHeld = () => {
  const held = useAtomValue(heldAtom)
  const all = AsyncResult.isSuccess(held) ? held.value : null
  return {
    chat: (chat: KeptChat) =>
      all === null ? chat.held !== null : all.chats.some(({ id }) => id === chat.id),
    profile: (profile: KeptProfile) =>
      all === null
        ? profile.held !== null
        : all.profiles.some(({ about }) => about === profile.about),
  }
}

function OldChats({
  found,
  reason,
  name,
  onBack,
}: {
  found: ReadonlyArray<Found>
  reason: Reason
  name: string | null
  onBack: () => void
}) {
  const isHeld = useIsHeld()
  const hold = useAtomSet(Moderation.mutation("HoldKept"), { mode: "promiseExit" })
  const { waiting, problem, decide } = useDecision()
  const keep = (copies: ReadonlyArray<{ chat: ChatId | null; about: UserId }>) =>
    void decide(
      async () => {
        const [first, ...rest] = copies.map(
          (copy) => () =>
            hold({
              payload: { ...copy, because: reason.because },
              reactivityKeys: [LOG, HELD, QUEUE],
            }),
        )
        if (first === undefined) throw new Error("Nothing to keep")
        let exit = await first()
        for (const next of rest) {
          if (exit._tag === "Failure") break
          exit = await next()
        }
        return exit
      },
      () => {},
    )
  const loose = found.flatMap(({ about, profile, chats }) => [
    ...(profile !== null && !profile.locked && !isHeld.profile(profile)
      ? [{ chat: null, about }]
      : []),
    ...chats
      .filter((chat) => !chat.locked && !isHeld.chat(chat))
      .map(({ id }) => ({ chat: id, about })),
  ])
  const count = found.reduce((sum, { chats, profile }) => sum + chats.length + (profile ? 1 : 0), 0)
  return (
    <Page className={loose.length === 0 ? "pb-8" : ""}>
      <Button variant="link" className="self-start" onClick={onBack}>
        Look for something else
      </Button>
      <Title>{name === null ? "The old chats" : `${name}’s old chats`}</Title>
      <Slip>
        {whys[reason.why]}: {reason.because}
      </Slip>
      {found.length === 0 && (
        <Text>
          Nobody has this phone number or email address. Someone who deleted their account is found
          by it for 30 days.
        </Text>
      )}
      {found.length > 0 && count === 0 && <Text>There are no copies any more.</Text>}
      {found.map(({ about, profile, chats }) => (
        <section key={about} className="flex flex-col divide-y divide-line">
          {found.length > 1 && <Heading className="pb-2">Person {shortId(about)}</Heading>}
          {profile !== null && (
            <Profile profile={profile} reason={reason} isHeld={isHeld.profile(profile)} />
          )}
          {chats.map((chat) => (
            <Chat
              key={chat.id}
              chat={chat}
              about={about}
              reason={reason}
              isHeld={isHeld.chat(chat)}
            />
          ))}
        </section>
      ))}
      {loose.length > 0 && (
        <Foot comes>
          <Problem text={problem} />
          <Button disabled={waiting} onClick={() => keep(loose)}>
            {loose.length === 1 ? "Keep it longer, for this" : "Keep all of it longer, for this"}
          </Button>
          <Text className="text-sm">
            Otherwise it’s deleted on the days above. We ask you every 90 days if it’s still needed.
          </Text>
        </Foot>
      )}
    </Page>
  )
}

const otherIn = ({ people: [a, b] }: KeptChat, about: UserId) => (a === about ? b : a)

function Chat({
  chat,
  about,
  reason,
  isHeld,
}: {
  chat: KeptChat
  about: UserId
  reason: Reason
  isHeld: boolean
}) {
  const open = useAtomSet(Moderation.mutation("OpenKeptChat"), { mode: "promiseExit" })
  return (
    <Copy
      copy={chat}
      isHeld={isHeld}
      // Whoever else was in it stays unnamed until it is opened.
      title={`A chat with person ${shortId(otherIn(chat, about))}`}
      ended={`Ended ${dayOf(chat.endedAt)}. `}
      open={() => open({ payload: { id: chat.id, about, ...reason }, reactivityKeys: [LOG] })}
    >
      {(opened) => <OpenedChat chat={opened} about={about} />}
    </Copy>
  )
}

function Profile({
  profile,
  reason,
  isHeld,
}: {
  profile: KeptProfile
  reason: Reason
  isHeld: boolean
}) {
  const open = useAtomSet(Moderation.mutation("OpenKeptProfile"), { mode: "promiseExit" })
  const { about } = profile
  return (
    <Copy
      copy={profile}
      isHeld={isHeld}
      title="The deleted profile"
      open={() => open({ payload: { about, ...reason }, reactivityKeys: [LOG] })}
    >
      {(opened) => <OpenedProfile profile={opened} />}
    </Copy>
  )
}

/** One copy, which stays closed until someone opens it. */
function Copy<A>({
  copy,
  isHeld,
  title,
  ended = "",
  open,
  children,
}: {
  copy: Pick<KeptChat, "deleteAt" | "locked">
  isHeld: boolean
  title: string
  ended?: string
  open: () => Promise<Exit.Exit<A, unknown>>
  children: (opened: A) => ReactNode
}) {
  const [opened, setOpened] = useState<{ readonly value: A } | null>(null)
  const { waiting, problem, decide } = useDecision()
  return (
    <section className="flex flex-col gap-3 py-4">
      <div className="flex items-center gap-3.5">
        <Tile icon={copy.locked ? "lock" : "todo"} color={copy.locked ? "brick" : "pine"} />
        <div className="min-w-0 flex-1">
          <Heading>{title}</Heading>
          <Text className="text-sm">
            {ended}
            {copy.locked
              ? "Locked for the police, with the rest of the material"
              : isHeld
                ? "Kept until you say so"
                : `Gone on ${dayOf(copy.deleteAt)}`}
          </Text>
        </div>
        {!copy.locked && opened === null && (
          <Button
            variant="line"
            size="small"
            disabled={waiting}
            onClick={() => void decide(open, (value) => setOpened({ value }))}
          >
            Open
          </Button>
        )}
      </div>
      <Problem text={problem} />
      {opened !== null && (
        <div className="flex animate-come flex-col gap-3">{children(opened.value)}</div>
      )}
    </section>
  )
}

const kinds = {
  photo: "photo",
  voice: "voice message",
  circle: "round video",
  video: "video",
} as const

const OpenedProfile = ({
  profile: { name, age, line, deletedAt, files },
}: {
  profile: OpenedKeptProfile
}) => (
  <div className="flex flex-col items-start gap-2">
    <Heading>
      {name}, {age}
    </Heading>
    {line !== "" && <Text className="text-ink">“{line}”</Text>}
    <Text>Account deleted {timeOf(deletedAt)}</Text>
    <div className="flex flex-wrap items-start gap-3">
      {files.map(({ id, isVideo, captions, path }) => (
        <KeptFile key={id} what={isVideo ? "video" : "photo"} path={path} captions={captions} />
      ))}
    </div>
  </div>
)

function OpenedChat({ chat, about }: { chat: OpenedKeptChat; about: UserId }) {
  const nameOf = (id: UserId) => chat.people.find((each) => each.id === id)?.name ?? "Somebody"
  return (
    <>
      {chat.hasOlder && (
        <Text>Only the newest {chat.messages.length} messages are shown. The copy has more.</Text>
      )}
      {chat.messages.length === 0 && <Text>Nobody wrote anything.</Text>}
      <ol className="flex flex-col gap-2.5 empty:hidden">
        {chat.messages.map(({ id, from, sentAt, what, path, words, text }) => (
          <Bubble key={id} isAbout={from === about} who={nameOf(from)} sentAt={sentAt}>
            {what !== "text" && <KeptFile what={what} path={path} />}
            {what === "voice" && <span>{saidIn(words)}</span>}
            {text !== "" && <span className="whitespace-pre-wrap">{text}</span>}
          </Bubble>
        ))}
      </ol>
      <Dates dates={chat.dates} nameOf={nameOf} />
    </>
  )
}

/** Loads only when someone asks for it. */
function KeptFile({
  what,
  path,
  captions = [],
}: {
  what: keyof typeof kinds
  path: string | null
  captions?: ReadonlyArray<string>
}) {
  const [isOpen, setIsOpen] = useState(false)
  if (path === null) return <span className="italic">A {kinds[what]} that only they saw</span>
  if (!isOpen) {
    return (
      <Button variant="line" size="small" onClick={() => setIsOpen(true)}>
        See the {kinds[what]}
      </Button>
    )
  }
  if (what === "voice") {
    // biome-ignore lint/a11y/useMediaCaption: the words stand under it
    return <audio controls src={path} className="max-w-full" />
  }
  return <File startsClear file={{ path, isVideo: what !== "photo", state: "shown", captions }} />
}
