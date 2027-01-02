import { useSegments } from "expo-router"
import { useEffect, useSyncExternalStore } from "react"
import { useOnBack } from "../offline/useReach.ts"
import { AskForReports } from "./AskForReports.tsx"
import { nowOn, reports } from "./notice.ts"

/**
 * Tells reports about errors which kind of screen is open, and sends those that had to wait. The
 * question whether we may have them waits for one of the tabs, so that it is never in the way.
 */
export function KnowScreen({ place }: { place: string }) {
  const segments: ReadonlyArray<string> = useSegments()
  const kind = place === "app" ? segments.join("/") || "feed" : place
  useEffect(() => nowOn(kind), [kind])
  useOnBack(reports.sendNow)
  const asks = useSyncExternalStore(reports.onChange, reports.asks, reports.asks)
  if (!asks || !kind.startsWith("(tabs)")) return null
  // Without an answer it stays off, like before, and nobody is asked twice.
  return <AskForReports onClose={() => reports.allowed() ?? reports.answer("no")} />
}
