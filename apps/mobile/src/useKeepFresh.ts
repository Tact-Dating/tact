import { RegistryContext } from "@effect/atom-react"
import type { AsyncResult, Atom } from "effect/reactivity"
import { useFocusEffect, useIsFocused } from "expo-router"
import { useCallback, useContext } from "react"
import { isOld } from "./isOld.ts"
import { useOnBack } from "./offline/useReach.ts"
import { useOnReturn } from "./useOnReturn.ts"

/** Asks again, but only if the last answer is old or was none. */
export const useRefreshOld = <A, E>(atom: Atom.Atom<AsyncResult.AsyncResult<A, E>>) => {
  const registry = useContext(RegistryContext)
  return useCallback(() => {
    if (isOld(registry.get(atom), Date.now())) registry.refresh(atom)
  }, [registry, atom])
}

/** For a tab. The tabs behind it stay as they are until someone opens them. */
export const useKeepFresh = <A, E>(atom: Atom.Atom<AsyncResult.AsyncResult<A, E>>) => {
  const refresh = useRefreshOld(atom)
  const focused = useIsFocused()
  useFocusEffect(refresh)
  const refreshShown = useCallback(() => focused && refresh(), [focused, refresh])
  useOnReturn(refreshShown)
  useOnBack(refreshShown)
}
