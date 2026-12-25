import { useAtomRefresh, useAtomSet, useAtomValue } from "@effect/atom-react"
import type { UserId } from "@tact/api"
import type { KeptChat, OpenedKeptChat, WhyKeptChat } from "@tact/api/moderation"
import type { Exit } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useId, useState } from "react"
import { HELD, LOG, Moderation, problemIn } from "./api.ts"
import { Bubble, Dates } from "./CasePage.tsx"
import { File } from "./Files.tsx"
import { Loaded } from "./Loaded.tsx"
import { Button } from "./ui/button.tsx"
import { Badge, Card, CardTitle, Input, Problem, Textarea } from "./ui/parts.tsx"
import { dayOf, shortId, timeOf, whys } from "./words.ts"

/** The server refuses less. */
const SHORTEST_REASON = 5

const DAY = 24 * 60 * 60 * 1000
/** Agreed: somebody looks at every hold again after so long. */
const LOOK_AGAIN = 90 * DAY

const heldAtom = Moderation.query("ListHeldChats", undefined, { reactivityKeys: [HELD] })

interface Reason {
  readonly why: WhyKeptChat
  readonly because: string
}

const isEnough = (because: string) => because.trim().length >= SHORTEST_REASON

/** One call at a time, and what went wrong with it. */
const useCall = () => {
  const [waiting, setWaiting] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const run = async <A,>(call: Promise<Exit.Exit<A, unknown>>) => {
    setWaiting(true)
    setProblem(null)
    const exit = await call
    setWaiting(false)
    setProblem(problemIn(exit))
    return exit._tag === "Success" ? exit : null
  }
  return { waiting, problem, run }
}

type Found = ReadonlyArray<{ readonly about: UserId; readonly chats: ReadonlyArray<KeptChat> }>

/** Locked copies of ended chats. Nobody can browse them, and each step needs a reason. */
export function KeptPage({ who: first }: { who: string }) {
  const find = useAtomSet(Moderation.mutation("FindKeptChats"), { mode: "promiseExit" })
  const [who, setWho] = useState(first)
  const [why, setWhy] = useState<WhyKeptChat>(first === "" ? "order" : "report")
  const [because, setBecause] = useState("")
  /** The reason belongs to what was found with it, also when the fields change afterwards. */
  const [answer, setAnswer] = useState<{ found: Found; reason: Reason } | null>(null)
  const { waiting, problem, run } = useCall()
  const search = async (reason: Reason) => {
    const exit = await run(find({ payload: { who, ...reason }, reactivityKeys: [LOG] }))
    setAnswer(exit && { found: exit.value, reason })
  }
  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardTitle>Copies of ended chats</CardTitle>
        <p className="text-sm text-muted-foreground">
          Copies stay for 90 days after a chat has ended. Look at one only for a report, a written
          order, or when someone's life is in danger. Every search and every opening is written into
          the log, with your name and your reason.
        </p>
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            void search({ why, because })
          }}
        >
          <label htmlFor="who" className="flex flex-col gap-1.5 text-sm">
            Phone number with country code, email address or id
            <Input
              id="who"
              value={who}
              autoComplete="off"
              onChange={(event) => setWho(event.target.value)}
            />
          </label>
          <fieldset className="flex flex-col gap-2 text-sm">
            <legend className="mb-1.5">Why do you need it?</legend>
            {(["report", "order", "danger"] as const).map((each) => (
              <label key={each} className="flex cursor-pointer items-center gap-3">
                <input
                  type="radio"
                  name="why"
                  className="shrink-0 accent-ring"
                  checked={why === each}
                  onChange={() => setWhy(each)}
                />
                {whys[each]}
              </label>
            ))}
          </fieldset>
          <label htmlFor="because" className="flex flex-col gap-1.5 text-sm">
            In your own words, like the number of the letter
            <Textarea
              id="because"
              value={because}
              maxLength={300}
              onChange={(event) => setBecause(event.target.value)}
            />
          </label>
          <Problem text={problem} />
          <Button
            type="submit"
            className="self-start"
            disabled={waiting || who.trim().length < 5 || !isEnough(because)}
          >
            Look for chats
          </Button>
        </form>
      </Card>
      {answer?.found.length === 0 && (
        <p className="text-sm text-muted-foreground">
          Nobody has this phone number or email address. Someone who deleted their account is found
          by it for 30 days.
        </p>
      )}
      {answer?.found.map(({ about, chats }) => (
        <Card key={about}>
          <CardTitle>Person {shortId(about)}</CardTitle>
          {chats.length === 0 && (
            <p className="text-sm text-muted-foreground">There are no copies of ended chats.</p>
          )}
          {chats.map((chat) => (
            <Chat key={chat.id} chat={chat} about={about} reason={answer.reason} />
          ))}
        </Card>
      ))}
      <Held />
    </div>
  )
}

const otherIn = ({ people: [a, b] }: KeptChat, about: UserId) => (a === about ? b : a)

const box = "flex flex-col gap-3 rounded-lg border border-border p-4"

function Chat({ chat, about, reason }: { chat: KeptChat; about: UserId; reason: Reason }) {
  const open = useAtomSet(Moderation.mutation("OpenKeptChat"), { mode: "promiseExit" })
  const [opened, setOpened] = useState<OpenedKeptChat | null>(null)
  const { waiting, problem, run } = useCall()
  const { id } = chat
  // The list below knows it better, once somebody has changed a hold here.
  const held = useAtomValue(heldAtom)
  const isHeld = AsyncResult.isSuccess(held)
    ? held.value.some((each) => each.id === id)
    : chat.held !== null
  return (
    <section className={box}>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="mr-2 text-sm font-medium">With person {shortId(otherIn(chat, about))}</h3>
        <Badge>Ended {timeOf(chat.endedAt)}</Badge>
        <Badge>{isHeld ? "On hold" : `Goes on ${dayOf(chat.deleteAt)}`}</Badge>
      </div>
      {chat.locked ? (
        <LockedAway />
      ) : (
        <>
          <Problem text={problem} />
          {opened === null ? (
            <Button
              variant="outline"
              size="small"
              className="self-start"
              disabled={waiting}
              onClick={async () => {
                const payload = { id, about, ...reason }
                const exit = await run(open({ payload, reactivityKeys: [LOG] }))
                setOpened(exit === null ? null : exit.value)
              }}
            >
              Open the chat
            </Button>
          ) : (
            <Opened chat={opened} about={about} />
          )}
          {!isHeld && (
            <HoldOrRelease
              chat={chat}
              about={about}
              does="hold"
              label="Keep it longer"
              hint="It isn't deleted until someone ends the hold."
            />
          )}
        </>
      )}
    </section>
  )
}

const LockedAway = () => (
  <p className="text-sm text-muted-foreground">
    Locked for the police, with the rest of the material. It doesn't open here, and nothing deletes
    it.
  </p>
)

const kinds = { photo: "photo", voice: "voice message", circle: "round video" } as const

function Opened({ chat, about }: { chat: OpenedKeptChat; about: UserId }) {
  const nameOf = (id: UserId) => {
    const name = chat.people.find((each) => each.id === id)?.name ?? ""
    return `${name} (${shortId(id)})`
  }
  return (
    <>
      {chat.hasOlder && (
        <p className="text-sm text-muted-foreground">
          Only the newest {chat.messages.length} messages are shown. The copy has more.
        </p>
      )}
      {chat.messages.length === 0 && (
        <p className="text-sm text-muted-foreground">Nobody wrote anything.</p>
      )}
      <ol className="flex max-h-[32rem] flex-col gap-2 overflow-y-auto rounded-lg bg-background p-4 empty:hidden">
        {chat.messages.map((message) => (
          <Bubble
            key={message.id}
            isAbout={message.from === about}
            who={nameOf(message.from)}
            sentAt={message.sentAt}
          >
            {message.what !== "text" && <KeptFile what={message.what} path={message.path} />}
            {message.what === "voice" && (
              <span className="italic">
                {message.words ?? "The phone didn't write down what was said."}
              </span>
            )}
            {message.text !== "" && (
              <span className="break-words whitespace-pre-wrap">{message.text}</span>
            )}
          </Bubble>
        ))}
      </ol>
      <Dates dates={chat.dates} nameOf={nameOf} />
    </>
  )
}

/** Loads only when someone asks for it. */
function KeptFile({ what, path }: { what: keyof typeof kinds; path: string | null }) {
  const [isOpen, setIsOpen] = useState(false)
  if (path === null) return <span className="italic">A {kinds[what]} that only they saw</span>
  if (!isOpen) {
    return (
      <Button variant="outline" size="small" onClick={() => setIsOpen(true)}>
        Load the {kinds[what]}
      </Button>
    )
  }
  if (what === "voice") {
    // biome-ignore lint/a11y/useMediaCaption: the words stand under it
    return <audio controls src={path} className="max-w-full" />
  }
  return <File startsClear file={{ path, isVideo: what === "circle", state: "shown" }} />
}

/** Everything about a hold needs a reason of its own. */
function HoldOrRelease({
  chat: { id },
  about,
  does,
  label,
  hint,
}: {
  chat: KeptChat
  about: UserId
  does: "hold" | "release"
  label: string
  hint: string
}) {
  const hold = useAtomSet(Moderation.mutation("HoldKeptChat"), { mode: "promiseExit" })
  const release = useAtomSet(Moderation.mutation("ReleaseKeptChat"), { mode: "promiseExit" })
  const field = useId()
  const [isOpen, setIsOpen] = useState(false)
  const [because, setBecause] = useState("")
  const { waiting, problem, run } = useCall()
  if (!isOpen) {
    return (
      <Button
        variant="link"
        size="small"
        className="self-start px-0"
        onClick={() => setIsOpen(true)}
      >
        {label}
      </Button>
    )
  }
  return (
    <form
      className="flex flex-col gap-2 text-sm"
      onSubmit={async (event) => {
        event.preventDefault()
        const call = { payload: { id, about, because }, reactivityKeys: [LOG, HELD] }
        const exit = await run(does === "hold" ? hold(call) : release(call))
        if (exit === null) return
        setIsOpen(false)
        setBecause("")
      }}
    >
      <label htmlFor={field}>{hint} Why?</label>
      <Input
        id={field}
        value={because}
        maxLength={300}
        onChange={(event) => setBecause(event.target.value)}
      />
      <Problem text={problem} />
      <div className="flex gap-2">
        <Button type="submit" size="small" disabled={waiting || !isEnough(because)}>
          {label}
        </Button>
        <Button variant="outline" size="small" onClick={() => setIsOpen(false)}>
          Go back
        </Button>
      </div>
    </form>
  )
}

/** So that no hold is forgotten. */
function Held() {
  const result = useAtomValue(heldAtom)
  const refresh = useAtomRefresh(heldAtom)
  return (
    <Card>
      <CardTitle>On hold</CardTitle>
      <p className="text-sm text-muted-foreground">
        These copies aren't deleted. Look at each one every 90 days, and end the hold when nobody
        needs it any more.
      </p>
      <Loaded result={result} onRetry={refresh}>
        {(all) =>
          all.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nothing is on hold.</p>
          ) : (
            all.map((chat) => <HeldChat key={chat.id} chat={chat} />)
          )
        }
      </Loaded>
    </Card>
  )
}

function HeldChat({ chat }: { chat: KeptChat }) {
  const { people, held, locked } = chat
  const [about, other] = people
  if (held === null) return null
  return (
    <section className={box}>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="mr-2 text-sm font-medium">
          Persons {shortId(about)} and {shortId(other)}
        </h3>
        <Badge>
          {held.by}, {dayOf(held.since)}
        </Badge>
        {!locked && Date.now() - held.since > LOOK_AGAIN && <Badge urgent>Look at it again</Badge>}
      </div>
      {locked ? (
        <LockedAway />
      ) : (
        <>
          <p className="text-sm break-words">“{held.because}”</p>
          <HoldOrRelease
            chat={chat}
            about={about}
            does="hold"
            label="It is still needed"
            hint="The 90 days until the next look start again."
          />
          <HoldOrRelease
            chat={chat}
            about={about}
            does="release"
            label="End the hold"
            hint="It is deleted when its time is over, or within the hour if it is over already."
          />
        </>
      )}
    </section>
  )
}
