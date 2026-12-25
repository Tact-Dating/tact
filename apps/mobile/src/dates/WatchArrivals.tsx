import { useAtom, useAtomValue } from "@effect/atom-react"
import type { ChatId, Spot } from "@tact/api"
import { Effect } from "effect"
import { AsyncResult } from "effect/reactivity"
import * as Location from "expo-location"
import { useCallback, useEffect, useState } from "react"
import { AppState } from "react-native"
import { liveChatAtom, threadAtom, useRemember } from "../chat/atoms.ts"
import type { Remembered } from "../chat/remembered.ts"
import { useNow } from "../useNow.ts"
import { useOnReturn } from "../useOnReturn.ts"
import { amThere, isExact } from "./amThere.ts"
import { awaited } from "./awaited.ts"
import { byItselfAtom } from "./byItself.ts"

/**
 * Says "I'm here" for whoever wanted that, around the time of a date and only while Tact is
 * open. Where the phone is stays in here, as when they tap it.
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

const isOpen = () => AppState.currentState !== "background"

function WatchSpot({ spot, onHere }: { spot: Spot; onHere: () => void }) {
  const [open, setOpen] = useState(isOpen)
  useEffect(() => {
    const subscription = AppState.addEventListener("change", () => setOpen(isOpen()))
    return () => subscription.remove()
  }, [])
  // biome-ignore lint/correctness/useExhaustiveDependencies: one date has one place and one answer
  useEffect(() => {
    if (!open) return
    let over = false
    let stop = () => {
      over = true
    }
    const watching = Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.High,
        distanceInterval: 10,
        timeInterval: 10_000,
        mayShowUserSettingsDialog: false,
      },
      (found) => {
        if (over || amThere(spot, found) !== "here") return
        stop()
        onHere()
      },
    )
    stop = () => {
      over = true
      void watching.then((it) => it.remove()).catch(() => undefined)
    }
    // They can still tap it.
    watching.catch(() => undefined)
    return () => stop()
  }, [open])
  return null
}
