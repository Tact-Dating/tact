import { useAtomRefresh, useAtomSet, useAtomValue } from "@effect/atom-react"
import type { ChatId, UserId } from "@tact/api"
import { HOLD_ASKED_AFTER, type KeptChat } from "@tact/api/moderation"
import { Duration } from "effect"
import { addressOf } from "./address.ts"
import { type Desk, HELD, LOG, Moderation, QUEUE } from "./api.ts"
import { Loaded } from "./Loaded.tsx"
import { Button } from "./ui/button.tsx"
import { Heading, Page, Problem, Text, Title, Top } from "./ui/parts.tsx"
import { useDecision } from "./useDecision.ts"
import { dayOf, shortId } from "./words.ts"

export const heldAtom = Moderation.query("ListHeld", undefined, { reactivityKeys: [HELD] })

interface Held {
  /** For the list only. */
  readonly id: string
  readonly copy: Pick<KeptChat, "held" | "locked">
  /** Null for a profile. */
  readonly chat: ChatId | null
  readonly about: UserId
  readonly title: string
}

/** Copies that nothing deletes. Every 90 days somebody asks whether they are still needed. */
export function HeldPage({ desk }: { desk: Desk }) {
  const result = useAtomValue(heldAtom)
  const refresh = useAtomRefresh(heldAtom)
  const nameOf = (id: UserId) =>
    desk.people.find((each) => each.id === id)?.name || `person ${shortId(id)}`
  return (
    <Loaded result={result} onRetry={refresh}>
      {({ profiles, chats }) => {
        const all: ReadonlyArray<Held> = [
          ...profiles.map((copy) => ({
            id: copy.about,
            copy,
            chat: null,
            about: copy.about,
            title: `The deleted profile of ${nameOf(copy.about)}`,
          })),
          ...chats.map((copy) => ({
            id: copy.id,
            copy,
            chat: copy.id,
            about: copy.people[0],
            title: `A chat of ${copy.people.map(nameOf).join(" and ")}`,
          })),
        ]
        const isDue = ({ copy }: Held) =>
          !copy.locked &&
          copy.held !== null &&
          Date.now() - copy.held.since >= Duration.toMillis(HOLD_ASKED_AFTER)
        const due = all.filter(isDue)
        const rest = all.filter((each) => !isDue(each))
        return (
          <Page className="pb-8">
            <Top back={addressOf({ at: due.length > 0 ? "todo" : "find" })} />
            <Title>{due.length > 0 ? "Is this still needed?" : "What we keep longer"}</Title>
            <Text>
              Nothing deletes these copies until you say so. Let go of what nobody needs any more.
            </Text>
            {all.length === 0 && <Text>There are none.</Text>}
            <ul className="flex flex-col divide-y divide-line">
              {due.map((each) => (
                <One key={each.id} {...each} isDue />
              ))}
              {rest.map((each) => (
                <One key={each.id} {...each} isDue={false} />
              ))}
            </ul>
          </Page>
        )
      }}
    </Loaded>
  )
}

function One({ copy: { held, locked }, chat, about, title, isDue }: Held & { isDue: boolean }) {
  const hold = useAtomSet(Moderation.mutation("HoldKept"), { mode: "promiseExit" })
  const release = useAtomSet(Moderation.mutation("ReleaseKept"), { mode: "promiseExit" })
  const { waiting, problem, decide } = useDecision()
  if (held === null) return null
  const call = (because: string) => ({
    payload: { chat, about, because },
    reactivityKeys: [LOG, HELD, QUEUE],
  })
  return (
    <li className="flex flex-col gap-2 py-4">
      <Heading>{title}</Heading>
      <Text>
        “{held.because}”. {held.by}, {dayOf(held.since)}
      </Text>
      {locked ? (
        <Text>Locked for the police, so nothing deletes it anyway.</Text>
      ) : (
        <>
          <Problem text={problem} />
          <div className="flex flex-wrap gap-2.5">
            {isDue && (
              <Button
                size="small"
                disabled={waiting}
                onClick={() =>
                  void decide(
                    () => hold(call(held.because)),
                    () => {},
                  )
                }
              >
                Still needed
              </Button>
            )}
            <Button
              variant="line"
              size="small"
              disabled={waiting}
              onClick={() =>
                void decide(
                  () => release(call(`Not needed any more: ${held.because}`.slice(0, 300))),
                  () => {},
                )
              }
            >
              Not needed any more
            </Button>
          </div>
          <Text className="text-sm">
            If you let go, it’s deleted when its 90 days are over, or within the hour if they are
            over already.
          </Text>
        </>
      )}
    </li>
  )
}
