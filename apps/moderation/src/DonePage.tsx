import { useAtomRefresh, useAtomValue } from "@effect/atom-react"
import type { UserId } from "@tact/api"
import { type KnownPerson, LOG_PAGE, type LogEntry } from "@tact/api/moderation"
import { useEffect, useId, useMemo, useState } from "react"
import { addressOf } from "./address.ts"
import { type Desk, LOG, Moderation } from "./api.ts"
import { decidedOf, deedOf } from "./history.ts"
import { Loaded } from "./Loaded.tsx"
import { TakeBack } from "./Next.tsx"
import { nameIn } from "./questions.ts"
import { Button } from "./ui/button.tsx"
import { Face, Heading, Input, Label, Line, Page, Slip, Text, Title } from "./ui/parts.tsx"
import { clockTime, dayName, shortId } from "./words.ts"

const SEARCH_WAITS = 300

/** What moderators did. Nothing here can be changed, apart from what nobody has heard of yet. */
export function DonePage({ desk }: { desk: Desk }) {
  const field = useId()
  const [typed, setTyped] = useState("")
  const [words, setWords] = useState("")
  const [opened, setOpened] = useState(false)
  // Not with every letter.
  useEffect(() => {
    const timer = setTimeout(() => setWords(typed.trim()), SEARCH_WAITS)
    return () => clearTimeout(timer)
  }, [typed])
  return (
    <Page hasTabs>
      <Title className="pt-2 text-[38px]">What was done</Title>
      {desk.decided.map((each) => (
        <Slip key={each.id}>
          <Heading>{decidedOf(each, nameIn(desk.people, each.about))}</Heading>
          <TakeBack decision={each} />
        </Slip>
      ))}
      <label htmlFor={field} className="flex flex-col gap-1.5 text-sm text-soft">
        Search
        <Input
          id={field}
          type="search"
          value={typed}
          maxLength={100}
          placeholder="A name or a letter’s number"
          onChange={(event) => setTyped(event.target.value)}
        />
      </label>
      <label className="flex min-h-11 cursor-pointer items-center gap-3 text-[15px]">
        <input
          type="checkbox"
          className="size-5 accent-pine"
          checked={opened}
          onChange={(event) => setOpened(event.target.checked)}
        />
        Also what was only opened
      </label>
      <Entries
        key={`${opened} ${words}`}
        words={words}
        opened={opened}
        moderator={desk.moderator}
      />
    </Page>
  )
}

interface Asked {
  readonly words: string
  readonly opened: boolean
  readonly moderator: string
}

function Entries(asked: Asked) {
  /** The number that each part starts after. */
  const [parts, setParts] = useState<ReadonlyArray<number | null>>([null])
  return parts.map((before) => (
    <Part
      key={before ?? "newest"}
      {...asked}
      before={before}
      onMore={before === parts.at(-1) ? (last) => setParts((all) => [...all, last]) : undefined}
    />
  ))
}

function Part({
  words,
  opened,
  moderator,
  before,
  onMore,
}: Asked & { before: number | null; onMore: ((last: number) => void) | undefined }) {
  const atom = useMemo(
    () => Moderation.query("ListLog", { before, words, opened }, { reactivityKeys: [LOG] }),
    [before, words, opened],
  )
  const result = useAtomValue(atom)
  const refresh = useAtomRefresh(atom)
  return (
    <Loaded result={result} onRetry={refresh}>
      {({ entries, people }) => {
        const last = entries.at(-1)
        const now = Date.now()
        const days = Map.groupBy(entries, ({ at }) => dayName(at, now))
        return (
          <>
            {entries.length === 0 && before === null && (
              <Text>{words === "" ? "Nothing yet." : "Nothing fits."}</Text>
            )}
            {[...days].map(([day, all]) => (
              <section key={day}>
                <Label>{day}</Label>
                <div>
                  {" "}
                  {all.map((entry) => (
                    <Entry
                      key={entry.number}
                      entry={entry}
                      person={people.find(({ id }) => id === entry.about)}
                      moderator={moderator}
                    />
                  ))}
                </div>{" "}
              </section>
            ))}
            {onMore && last && entries.length === LOG_PAGE && (
              <Button variant="line" className="self-start" onClick={() => onMore(last.number)}>
                Show older ones
              </Button>
            )}
          </>
        )
      }}
    </Loaded>
  )
}

const nameOf = (person: KnownPerson | undefined, id: UserId) =>
  person?.name || `person ${shortId(id)}`

const Entry = ({
  entry,
  person,
  moderator,
}: {
  entry: LogEntry
  person: KnownPerson | undefined
  moderator: string
}) => {
  const [title, sub] = deedOf(entry, nameOf(person, entry.about))
  return (
    <Line
      // There is no page about somebody without a case, like who only asked us to delete the account.
      href={person && addressOf({ at: "case", id: entry.about, step: "all" })}
      title={title}
      sub={[clockTime(entry.at), entry.moderator !== moderator && entry.moderator, sub]
        .filter(Boolean)
        .join(" · ")}
      left={<Face person={person} />}
    />
  )
}
