import { useAtomRefresh } from "@effect/atom-react"
import type { MyProfile } from "@tact/api"
import { useIsFocused } from "expo-router"
import { useCallback, useEffect } from "react"
import { AppState } from "react-native"
import { profileAtom } from "../api.ts"
import { useOnReturn } from "../useOnReturn.ts"
import { nextLook } from "./nextLook.ts"

/**
 * Asks again for the own profile while a photo or the video in it waits for its check, so that
 * the screen shows by itself how it went. Only for the screen that someone looks at.
 */
export const useAwaitCheck = (profile: MyProfile | undefined) => {
  const refresh = useAtomRefresh(profileAtom)
  const focused = useIsFocused()
  // Another photo starts the wait anew.
  const waiting = [...(profile?.photos ?? []), ...(profile?.video ? [profile.video] : [])]
    .filter(({ state }) => state === "checking" || state === "asked")
    .map(({ id }) => id)
    .join(" ")
  const isWaiting = focused && waiting !== ""

  // biome-ignore lint/correctness/useExhaustiveDependencies: see `waiting`
  useEffect(() => {
    if (!isWaiting) return
    const start = Date.now()
    let timer: ReturnType<typeof setTimeout>
    const plan = () => {
      timer = setTimeout(
        () => {
          if (AppState.currentState !== "background") refresh()
          plan()
        },
        nextLook(Date.now() - start),
      )
    }
    plan()
    return () => clearTimeout(timer)
  }, [isWaiting, waiting, refresh])
  useOnReturn(useCallback(() => isWaiting && refresh(), [isWaiting, refresh]))
}
