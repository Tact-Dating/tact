import { useAtomSet } from "@effect/atom-react"
import { useRouter } from "expo-router"
import { sessionAtom } from "../session.ts"

/** Back to the welcome screen. This phone forgets who was signed in. */
export const useLeave = () => {
  const router = useRouter()
  const setSession = useAtomSet(sessionAtom)
  return () => {
    if (router.canDismiss()) router.dismissAll()
    // The router moves a moment later, and needs its screens until then.
    setTimeout(() => setSession(null))
  }
}
