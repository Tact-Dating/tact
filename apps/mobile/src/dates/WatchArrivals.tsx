import { useAtom, useAtomValue } from "@effect/atom-react"
import type { ChatId, Spot } from "@tact/api"
import { Effect } from "effect"
import { AsyncResult } from "effect/reactivity"
import * as Location from "expo-location"
import { useCallback, useEffect } from "react"
import { liveChatAtom, threadAtom, useRemember } from "../chat/atoms.ts"
import type { Remembered } from "../chat/remembered.ts"
import { useNow } from "../useNow.ts"
import { useOnReturn } from "../useOnReturn.ts"
import { amThere, isExact } from "./amThere.ts"
import { awaited } from "./awaited.ts"
import { byItselfAtom } from "./byItself.ts"
import { locate, locateAgain } from "./locate.ts"

/**
 * Says "I'm here" for whoever wanted that, around the time of a date. It begins when they
 * open Tact then, and goes on when they lock the phone. Where that is stays in here.
 */
export function WatchArrivals({ chats }: { chats: Remembered }) {
  const [byItself, setByItself] = useAtom(byItselfAtom)
  const now = useNow()
  const wanted = byItself === "yes"
  // Without the permission it would be an empty promise. The next date asks again.
  const check = useCallback(async () => {
    if (wanted && !isExact(await Location.getForegroundPermissionsAsync())) setByItself(null)
  }, [wanted, setByItself])
  useEffect(() => void check(), [check])
  useOnReturn(check)

  if (!wanted) return null
  return [...chats]
    .filter(([, thread]) => awaited(thread, now) !== null)
    .map(([id]) => <WatchArrival key={id} id={id} />)
}

/** Connects to the chat too, because the date can be off by now. */
function WatchArrival({ id }: { id: ChatId }) {
  useRemember(id)
  const thread = useAtomValue(threadAtom(id))
  const live = useAtomValue(liveChatAtom(id))
  const date = awaited(thread, useNow())
  if (date === null || date.spot === null || !AsyncResult.isSuccess(live)) return null
  const { aboutDate } = live.value
  return (
    <WatchSpot
      key={date.id}
      spot={date.spot}
      onHere={() => void Effect.runFork(aboutDate({ _tag: "ImHere", id: date.id }))}
    />
  )
}

function WatchSpot({ spot, onHere }: { spot: Spot; onHere: () => void }) {
  // biome-ignore lint/correctness/useExhaustiveDependencies: one date has one place and one answer
  useEffect(() => {
    const stop = locate((found) => {
      if (amThere(spot, found) !== "here") return
      stop()
      onHere()
    })
    return stop
  }, [])
  useOnReturn(locateAgain)
  return null
}
