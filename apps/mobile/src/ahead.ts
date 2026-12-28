import { RegistryContext } from "@effect/atom-react"
import { type AsyncResult, Atom, type AtomRegistry } from "effect/reactivity"
import { useContext } from "react"
import type { Action } from "./offline/actions.ts"
import { outboxAtom } from "./offline/outbox.ts"
import { type Answer, withAnswer, withChanges } from "./withChanges.ts"

export interface Ahead<A, E> {
  readonly server: Atom.Atom<AsyncResult.AsyncResult<A, E>>
  /** Looks like the answer of the server, but is ahead of it. */
  readonly shown: Atom.Atom<AsyncResult.AsyncResult<A, E>>
  /** What the server said after saving a change, so that nobody has to ask again. */
  readonly answer: Atom.Writable<Answer<A> | null>
}

/**
 * Shows something from the server together with the changes that it doesn't know yet, see
 * `useSendBehind`. Only for what nobody has to wait for. Paying, deleting an account or
 * withdrawing the consent have to be done before the app says so.
 */
export const makeAhead = <A, E>(
  server: Atom.Atom<AsyncResult.AsyncResult<A, E>>,
  /** What an action changes here, or null when it is about something else. */
  changeOf: (action: Action) => ((value: A) => A) | null,
): Ahead<A, E> => {
  const answer = Atom.keepAlive(Atom.make<Answer<A> | null>(null))
  const shown = Atom.readable(
    (get) => {
      const changes = get(outboxAtom).flatMap(({ action, savedAt }) => {
        const apply = changeOf(action)
        return apply === null ? [] : [{ apply, savedAt }]
      })
      return withChanges(withAnswer(get(server), get(answer)), changes)
    },
    (refresh) => refresh(server),
  )
  return { server, shown, answer }
}

/** Shows what the server answered to a change, instead of asking it again. */
export const takeAnswer = <A, E>(
  registry: AtomRegistry.AtomRegistry,
  { server, answer }: Ahead<A, E>,
  value: A,
) => {
  registry.set(answer, { value, at: Date.now() })
  // An answer on its way may not know about the change yet.
  if (registry.get(server).waiting) registry.refresh(server)
}

export const useTakeAnswer = <A, E>(ahead: Ahead<A, E>) => {
  const registry = useContext(RegistryContext)
  return (value: A) => takeAnswer(registry, ahead, value)
}
