import { useAtomSet, useAtomValue } from "@effect/atom-react"
import type { KnownPerson } from "@tact/api/moderation"
import { AsyncResult } from "effect/reactivity"
import { useId, useState } from "react"
import { addressOf } from "./address.ts"
import { LOG, Moderation } from "./api.ts"
import { Button } from "./ui/button.tsx"
import {
  Face,
  Input,
  Label,
  Line,
  Lines,
  Page,
  Problem,
  Slip,
  Text,
  Tile,
  Title,
} from "./ui/parts.tsx"
import { useDecision } from "./useDecision.ts"
import { shortId } from "./words.ts"

const openedAtom = Moderation.query(
  "ListLog",
  { before: null, words: "", opened: true },
  { reactivityKeys: [LOG] },
)
const SHOWN_LATELY = 5

/** For an email from someone, or a letter from the police. */
export function FindPage() {
  const find = useAtomSet(Moderation.mutation("FindPeople"), { mode: "promiseExit" })
  const field = useId()
  const [who, setWho] = useState("")
  const [found, setFound] = useState<ReadonlyArray<KnownPerson> | null>(null)
  const { waiting, problem, decide } = useDecision()
  return (
    <Page hasTabs>
      <Title className="pt-2 text-[38px]">Find someone</Title>
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault()
          setFound(null)
          void decide(() => find({ payload: { who }, reactivityKeys: [LOG] }), setFound)
        }}
      >
        <label htmlFor={field} className="text-sm text-soft">
          Phone number with country code, email address or id
        </label>
        <Input
          id={field}
          value={who}
          autoComplete="off"
          onChange={(event) => setWho(event.target.value)}
        />
        <Problem text={problem} />
        <Button type="submit" disabled={waiting || who.trim().length < 5}>
          Find
        </Button>
      </form>
      <Text className="text-sm">
        You never see anyone’s number or address here, only whether it fits.
      </Text>
      {found?.length === 0 && (
        <Slip>
          Nobody with a report or a decision fits. You can still look for old chats, if you have a
          reason.
        </Slip>
      )}
      {found !== null && found.length > 0 && (
        <section aria-live="polite">
          <Label>Found</Label>
          <People all={found} />
        </section>
      )}
      <Lines aria-label="More">
        <Line
          href={addressOf({ at: "delete" })}
          title="Delete an account"
          sub="When someone asks for it by email"
          left={<Tile icon="mail" />}
        />
        <Line
          href={addressOf({ at: "kept" })}
          title="Look at old chats"
          sub="Locked. Needs a reason, like a letter from a court"
          left={<Tile icon="lock" color="night" />}
        />
        <Line
          href={addressOf({ at: "held" })}
          title="What we keep longer"
          sub="Copies that aren’t deleted after 90 days"
          left={<Tile icon="clock" />}
        />
      </Lines>
      <Lately />
    </Page>
  )
}

function Lately() {
  const result = useAtomValue(openedAtom)
  if (!AsyncResult.isSuccess(result)) return null
  const { entries, people } = result.value
  const ids = [...new Set(entries.filter(({ did }) => did === "openedCase").map((e) => e.about))]
  const all = ids
    .slice(0, SHOWN_LATELY)
    .flatMap((id) => people.find((each) => each.id === id) ?? [])
  if (all.length === 0) return null
  return (
    <section>
      <Label>Looked at lately</Label>
      <People all={all} />
    </section>
  )
}

const People = ({ all }: { all: ReadonlyArray<KnownPerson> }) => (
  <Lines aria-label="People">
    {all.map((person) => (
      <Line
        key={person.id}
        href={addressOf({ at: "case", id: person.id, step: "all" })}
        title={person.name || `Person ${shortId(person.id)}`}
        left={<Face person={person} />}
      />
    ))}
  </Lines>
)
