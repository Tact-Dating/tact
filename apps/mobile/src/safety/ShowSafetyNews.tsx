import { useAtomSet, useAtomValue } from "@effect/atom-react"
import { AsyncResult } from "effect/reactivity"
import { usePathname, useRootNavigationState, useRouter } from "expo-router"
import { useEffect } from "react"
import { askWhoIAmAtom } from "../session.ts"
import { useRefreshOld } from "../useKeepFresh.ts"
import { useOnReturn } from "../useOnReturn.ts"
import { itemsOf, newCheckIn } from "./news.ts"
import { readNewsAtom, safetyNewsAtom, useMarkRead } from "./newsAtoms.ts"

/** Opens what moderators decided, when the app starts and when someone comes back to it. */
export function ShowSafetyNews() {
  const router = useRouter()
  const path = usePathname()
  const ready = useRootNavigationState()?.key !== undefined
  const result = useAtomValue(safetyNewsAtom)
  useOnReturn(useRefreshOld(safetyNewsAtom))
  const read = useAtomValue(readNewsAtom)
  const markRead = useMarkRead()
  const askWhoIAm = useAtomSet(askWhoIAmAtom)

  const news = AsyncResult.isSuccess(result) ? result.value : null
  const hasItems = news !== null && itemsOf(news, read).length > 0
  const newCheck = news === null ? undefined : newCheckIn(news, read)?.id
  useEffect(() => {
    if (!ready || path === "/safety-news") return
    if (hasItems) return router.push("/safety-news")
    if (newCheck === undefined) return
    markRead({ decisions: [newCheck], answers: [] })
    askWhoIAm((times) => times + 1)
    if (path !== "/face-check") router.push("/face-check")
  })
  return null
}
