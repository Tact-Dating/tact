import { useAtomRefresh } from "@effect/atom-react"
import type { MyProfile } from "@tact/api"
import { useEffect } from "react"
import { profileAtom } from "../api.ts"
import { useLive } from "../inbox/atoms.ts"
import { inCheck } from "./inCheck.ts"

/** The server gives up on the automatic check after 20 seconds, and leaves it to a person. */
const CHECK_IS_OVER = 25_000

/**
 * For screens with the own photos: the server says when a moderator has decided about one. There
 * are no tabs during sign-up, so this keeps the connection too.
 */
export const useAwaitCheck = (profile: MyProfile | undefined) => {
  useLive()
  const refresh = useAtomRefresh(profileAtom)
  const waiting = inCheck(profile).join(" ")
  // The automatic check answers only the phone that sent the photo. If the app was closed in
  // between, nobody has heard it, so this looks once.
  useEffect(() => {
    if (waiting === "") return
    const timer = setTimeout(refresh, CHECK_IS_OVER)
    return () => clearTimeout(timer)
  }, [waiting, refresh])
}
