import { RegistryContext, useAtomValue } from "@effect/atom-react"
import type { Exit } from "effect"
import { Atom } from "effect/reactivity"
import { useContext } from "react"
import { savedAtom } from "../chat/saved.ts"
import { type Action, type Entry, isWaiting, withEntry } from "./actions.ts"
import type { Sent } from "./send.ts"
import { useAway } from "./useReach.ts"
import { watch } from "./watch.ts"

/**
 * What still has to reach the server, the oldest first. `KeepOutbox` sends it, and `KeepChats`
 * keeps it on the phone while the app is closed.
 */
export const outboxAtom = Atom.keepAlive(
  Atom.writable(
    (get): ReadonlyArray<Entry> => get.once(savedAtom).waiting,
    (ctx, entries: ReadonlyArray<Entry>) => ctx.setSelf(entries),
  ),
)

/** What to tell someone when a change could not be saved. They can be anywhere by then. */
export const notSavedAtom = Atom.keepAlive(Atom.make<string | null>(null))

/** A note in the same place about something that went as it should. */
export const toldAtom = Atom.keepAlive(Atom.make<string | null>(null))

export type Outcome =
  | { readonly _tag: "Saved"; readonly sent: Sent }
  | { readonly _tag: "Refused"; readonly exit: Exit.Exit<unknown, unknown> }
  /** It goes out later. Nobody has to stay for it. */
  | { readonly _tag: "Waits" }

/** Whoever still wants to know what became of an action. */
const asking = new Map<string, (outcome: Outcome) => void>()

export const tellOutcome = (id: string, outcome: Outcome) => asking.get(id)?.(outcome)

/** In milliseconds. After this it counts as waiting, even if nobody knows yet why. */
const ANSWERS_WITHIN = 5000

const isAway = () => watch.now() === "noInternet" || watch.now() === "down"

let count = 0
const newId = () => {
  count += 1
  return `${Date.now()} ${count}`
}

/** Shows something at once and sends it behind that. */
export const useSendBehind = () => {
  const registry = useContext(RegistryContext)
  return (action: Action): Promise<Outcome> => {
    const id = newId()
    registry.set(notSavedAtom, null)
    const outcome = new Promise<Outcome>((resolve) => {
      const done = (outcome: Outcome) => {
        asking.delete(id)
        clearTimeout(timer)
        stop()
        resolve(outcome)
      }
      const timer = setTimeout(() => done({ _tag: "Waits" }), ANSWERS_WITHIN)
      const stop = watch.onChange(() => isAway() && done({ _tag: "Waits" }))
      asking.set(id, done)
      if (isAway()) done({ _tag: "Waits" })
    })
    registry.update(outboxAtom, (all) => withEntry(all, { id, action, savedAt: null }))
    return outcome
  }
}

/** Waits until the server has everything or has refused it, or until it can't be reached. */
export const useAllSaved = () => {
  const registry = useContext(RegistryContext)
  return () =>
    new Promise<void>((resolve) => {
      const isDone = () => isAway() || !registry.get(outboxAtom).some(isWaiting)
      if (isDone()) return resolve()
      const look = () => {
        if (!isDone()) return
        stopOutbox()
        stopWatch()
        resolve()
      }
      const stopOutbox = registry.subscribe(outboxAtom, look)
      const stopWatch = watch.onChange(look)
    })
}

/** The newest action that waits for the internet and that someone should know about. */
export const useWaiting = <Tag extends Action["_tag"]>(tag: Tag) => {
  const away = useAway()
  const found = useAtomValue(outboxAtom).findLast(
    (entry) => isWaiting(entry) && entry.action._tag === tag,
  )
  if (away === null) return null
  return (found?.action as Extract<Action, { readonly _tag: Tag }> | undefined) ?? null
}
