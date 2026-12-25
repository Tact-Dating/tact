import { RegistryContext, useAtomSet } from "@effect/atom-react"
import { Exit } from "effect"
import { type AsyncResult, Atom } from "effect/reactivity"
import { useContext } from "react"
import { accountProblem, failureOf } from "./account/problems.ts"
import { useTexts } from "./texts/useTexts.ts"
import { type Answer, type Change, withAnswer, withChanges } from "./withChanges.ts"

export interface Ahead<A, E> {
  readonly server: Atom.Atom<AsyncResult.AsyncResult<A, E>>
  /** Looks like the answer of the server, but is ahead of it. */
  readonly shown: Atom.Atom<AsyncResult.AsyncResult<A, E>>
  readonly changes: Atom.Writable<ReadonlyArray<Change<A>>>
  /** What the server said after saving a change, so that nobody has to ask again. */
  readonly answer: Atom.Writable<Answer<A> | null>
}

export const makeAhead = <A, E>(server: Atom.Atom<AsyncResult.AsyncResult<A, E>>): Ahead<A, E> => {
  const changes = Atom.keepAlive(Atom.make<ReadonlyArray<Change<A>>>([]))
  const answer = Atom.keepAlive(Atom.make<Answer<A> | null>(null))
  const shown = Atom.readable(
    (get) => withChanges(withAnswer(get(server), get(answer)), get(changes)),
    (refresh) => refresh(server),
  )
  return { server, shown, changes, answer }
}

/** What to tell someone when a change could not be saved. They can be anywhere by then. */
export const notSavedAtom = Atom.keepAlive(Atom.make<string | null>(null))

// One after the other, so that the last tap is also the last one the server gets.
let queue: Promise<unknown> = Promise.resolve()

/** Until the server has everything, or has refused it. */
export const allSaved = () => queue

/** Saves something behind what is shown, and tells people if that failed. Says if it was saved. */
export const useBehind = () => {
  const texts = useTexts()
  const tell = useAtomSet(notSavedAtom)
  return <A>(
    save: () => Promise<Exit.Exit<A, unknown>>,
    after: (saved: { readonly answer: A } | null) => void,
  ): Promise<boolean> => {
    tell(null)
    const saved = queue.then(async () => {
      const exit = await save()
      const failure = failureOf(exit)
      after(Exit.isSuccess(exit) ? { answer: exit.value } : null)
      if (failure === null) return true
      tell(failure === "other" ? texts.problems.notSaved : accountProblem(failure, texts))
      return false
    })
    queue = saved
    return saved
  }
}

/** Shows what the server answered to a change, instead of asking it again. */
export const useTakeAnswer = <A, E>({ server, answer }: Ahead<A, E>) => {
  const registry = useContext(RegistryContext)
  return (value: A) => {
    registry.set(answer, { value, at: Date.now() })
    // An answer on its way may not know about the change yet.
    if (registry.get(server).waiting) registry.refresh(server)
  }
}

/**
 * Shows a change at once and saves it behind that. If saving fails, the change is
 * taken back and a note says so, also when the screen is closed by then.
 *
 * Only for what nobody has to wait for. Paying, deleting an account or withdrawing
 * the consent have to be done before the app says so.
 *
 * What the server answers is shown from then on. If it answers nothing, `save` has to
 * make the app ask for it again.
 */
export const useAhead = <A, E>(ahead: Ahead<A, E>) => {
  const setChanges = useAtomSet(ahead.changes)
  const take = useTakeAnswer(ahead)
  const behind = useBehind()
  return (apply: (value: A) => A, save: () => Promise<Exit.Exit<A | undefined, unknown>>) => {
    const change: Change<A> = { apply, savedAt: null }
    setChanges((all) => [...all, change])
    return behind(save, (saved) => {
      const isKnown = saved?.answer !== undefined
      if (saved?.answer !== undefined) take(saved.answer)
      setChanges((all) =>
        all.flatMap((each) => {
          if (each !== change) return [each]
          return saved && !isKnown ? [{ apply, savedAt: Date.now() }] : []
        }),
      )
    })
  }
}
