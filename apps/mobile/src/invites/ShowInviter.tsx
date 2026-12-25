import { useAtomValue } from "@effect/atom-react"
import { AsyncResult } from "effect/reactivity"
import { usePathname, useRootNavigationState, useRouter } from "expo-router"
import { useEffect, useRef } from "react"
import { inviterAtom } from "../api.ts"
import { useKept } from "../offline/useReach.ts"
import { sessionAtom } from "../session.ts"

/** Shows once who sent the link that someone joined with, as soon as they are through the face check. */
export function ShowInviter() {
  const me = useAtomValue(sessionAtom)?.me
  if (me?.faceCheck.state !== "passed" || me.consent?.withdrawnAt != null) return null
  return <Show key={me.id} />
}

function Show() {
  const router = useRouter()
  const path = usePathname()
  const ready = useRootNavigationState()?.key !== undefined
  useKept(inviterAtom)
  const result = useAtomValue(inviterAtom)
  const isThere = AsyncResult.isSuccess(result) && result.value !== null
  // Whoever leaves the screen without an answer is asked again when the app opens next time.
  const shown = useRef(false)
  useEffect(() => {
    if (!ready || !isThere || shown.current || path !== "/") return
    shown.current = true
    router.push("/inviter")
  })
  return null
}
