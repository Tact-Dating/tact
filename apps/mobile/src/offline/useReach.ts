import { RegistryContext, useAtomMount } from "@effect/atom-react"
import { AsyncResult, type Atom } from "effect/reactivity"
import { useContext, useEffect, useSyncExternalStore } from "react"
import { watch } from "./watch.ts"

export const useReach = () => useSyncExternalStore(watch.onChange, watch.now, watch.now)

/** Why things have to wait, or null while the app gets through. Short gaps don't count. */
export const useAway = () => {
  const reach = useReach()
  return reach === "noInternet" || reach === "down" ? reach : null
}

/** Runs when the app gets through again. */
export const useOnBack = (action: (wasGone: boolean) => void) =>
  useEffect(() => watch.onBack(action), [action])

/** Asks again when the app gets through, if the last answer was none. */
export const useAgainOnBack = <A, E>(atom: Atom.Atom<AsyncResult.AsyncResult<A, E>>) => {
  const registry = useContext(RegistryContext)
  useEffect(
    () =>
      watch.onBack(() => {
        const result = registry.get(atom)
        if (AsyncResult.isFailure(result) && !result.waiting) registry.refresh(atom)
      }),
    [registry, atom],
  )
}

/** Keeps something from the server loaded, also when it fails at first. */
export const useKept = <A, E>(atom: Atom.Atom<AsyncResult.AsyncResult<A, E>>) => {
  useAtomMount(atom)
  useAgainOnBack(atom)
}
