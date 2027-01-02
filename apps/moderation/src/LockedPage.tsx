import { useAtomSet } from "@effect/atom-react"
import type { UserId } from "@tact/api"
import { useState } from "react"
import { goOnTo } from "./address.ts"
import { type Desk, LOG, Moderation, QUEUE } from "./api.ts"
import { newDecisionId } from "./newDecisionId.ts"
import { Button } from "./ui/button.tsx"
import { DarkPage, Heading, Problem, Text, Tile, Title, Top } from "./ui/parts.tsx"
import { useDecision } from "./useDecision.ts"
import { useNow } from "./useNow.ts"
import { clockTime } from "./words.ts"

const steps = [
  ["Report it today", "To the police, and to dyzurnet.pl. You are the one who does this."],
  ["Copy nothing", "No screenshot, and send it to nobody."],
  ["Don’t write to anyone in it", "Leave that to the police."],
] as const

/** Sexual material with somebody under 18: closed, kept as it is, and now to be reported. */
export function LockedPage({ id, desk }: { id: UserId; desk: Desk }) {
  const call = { payload: { about: id }, reactivityKeys: [QUEUE, LOG] }
  const told = useAtomSet(Moderation.mutation("ToldPolice"), { mode: "promiseExit" })
  const later = useAtomSet(Moderation.mutation("RemindLater"), { mode: "promiseExit" })
  const unlock = useAtomSet(Moderation.mutation("UnlockMaterial"), { mode: "promiseExit" })
  const { waiting, problem, decide } = useDecision()
  const locked = desk.queue.locked.find(({ about }) => about === id)
  const now = useNow()
  const toList = () => goOnTo({ at: "todo" })
  const until = locked?.canUnlockUntil ?? null
  return (
    <DarkPage ground="brick">
      <Top back="#/todo" />
      <Tile icon="lock" color="butter" className="size-14 animate-pop" />
      <Title className="text-[38px]">Closed and locked</Title>
      <Text className="text-[17px] text-white">
        Nobody can see it any more, and nothing of it gets deleted. Now do this:
      </Text>
      <ol className="mt-2 flex flex-col gap-5">
        {steps.map(([title, text], at) => (
          <li key={title} className="flex gap-3.5">
            <span
              aria-hidden="true"
              className="flex size-8 shrink-0 items-center justify-center rounded-md bg-butter font-semibold text-ink"
            >
              {at + 1}
            </span>
            <div>
              <Heading>{title}</Heading>
              <Text className="text-white">{text}</Text>
            </div>
          </li>
        ))}
      </ol>
      {locked !== undefined && (
        <div className="mt-auto flex flex-col gap-2 pt-6">
          {until !== null && until > now && (
            <Text className="text-white">
              If you unlock it, the account opens again. Its chats have ended, and they can’t come
              back.
            </Text>
          )}
          <Problem text={problem} />
          <Button
            variant="butter"
            disabled={waiting}
            onClick={() => void decide(() => told(call), toList)}
          >
            I’ve reported it
          </Button>
          <div className="flex flex-wrap justify-between gap-x-6">
            <Button
              variant="link"
              disabled={waiting}
              onClick={() => void decide(() => later(call), toList)}
            >
              Remind me in an hour
            </Button>
            {until !== null && until > now && (
              <Button
                variant="link"
                disabled={waiting}
                onClick={() =>
                  void decide(
                    () => unlock(call),
                    () => goOnTo({ at: "case", id }, "out"),
                  )
                }
              >
                That was a mistake, until {clockTime(until)}
              </Button>
            )}
          </div>
        </div>
      )}
    </DarkPage>
  )
}

/** Closes the account at once. Nothing is deleted, and nobody can look at it here again. */
export function LockButton({ about, children }: { about: UserId; children: string }) {
  const lock = useAtomSet(Moderation.mutation("LockMaterial"), { mode: "promiseExit" })
  const [id] = useState(() => newDecisionId(about))
  const { waiting, problem, decide } = useDecision()
  return (
    <>
      <Problem text={problem} />
      <Button
        variant="danger"
        disabled={waiting}
        onClick={() =>
          void decide(
            () => lock({ payload: { id, about }, reactivityKeys: [QUEUE, LOG] }),
            () => goOnTo({ at: "locked", id: about }),
          )
        }
      >
        {children}
      </Button>
    </>
  )
}
