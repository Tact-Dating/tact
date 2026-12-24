import { useAtomSet } from "@effect/atom-react"
import type { Exit } from "effect"
import { type AsyncResult, Atom } from "effect/reactivity"
import { accountProblem, failureOf } from "./account/problems.ts"
import { useTexts } from "./texts/useTexts.ts"
import { type Change, withChanges } from "./withChanges.ts"

export interface Ahead<A, E> {
  /** Looks like the answer of the server, but is ahead of it. */
  readonly shown: Atom.Atom<AsyncResult.AsyncResult<A, E>>
  readonly changes: Atom.Writable<ReadonlyArray<Change<A>>>
}

export const makeAhead = <A, E>(server: Atom.Atom<AsyncResult.AsyncResult<A, E>>): Ahead<A, E> => {
  const changes = Atom.keepAlive(Atom.make<ReadonlyArray<Change<A>>>([]))
  const shown = Atom.readable(
    (get) => withChanges(get(server), get(changes)),
    (refresh) => refresh(server),
  )
  return { shown, changes }
}

/** What to tell someone when a change could not be saved. They can be anywhere by then. */
export const notSavedAtom = Atom.keepAlive(Atom.make<string | null>(null))

// One after the other, so that the last tap is also the last one the server gets.
let queue: Promise<unknown> = Promise.resolve()

/** Until the server has everything, or has refused it. */
export const allSaved = () => queue

/**
 * Shows a change at once and saves it behind that. If saving fails, the change is
 * taken back and a note says so, also when the screen is closed by then.
 *
 * Only for what nobody has to wait for. Paying, deleting an account or withdrawing
 * the consent have to be done before the app says so.
 */
export const useAhead = <A, E>({ changes }: Ahead<A, E>) => {
  const texts = useTexts()
  const setChanges = useAtomSet(changes)
  const tell = useAtomSet(notSavedAtom)
  return (apply: (value: A) => A, save: () => Promise<Exit.Exit<unknown, unknown>>) => {
    const change: Change<A> = { apply, savedAt: null }
    setChanges((all) => [...all, change])
    tell(null)
    queue = queue.then(async () => {
      const failure = failureOf(await save())
      setChanges((all) =>
        all.flatMap((each) => {
          if (each !== change) return [each]
          return failure === null ? [{ apply, savedAt: Date.now() }] : []
        }),
      )
      if (failure === null) return
      tell(failure === "other" ? texts.problems.notSaved : accountProblem(failure, texts))
    })
  }
}
