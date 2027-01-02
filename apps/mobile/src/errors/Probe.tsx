import { File, Paths } from "expo-file-system"
import { useEffect, useState } from "react"
import { reports } from "./notice.ts"

// Only to try this on an emulator. Goes away before the merge.
const file = new File(Paths.cache, "tact-app-errors")
const kept = () => (file.exists ? file.textSync() : null)
const atStart = kept()
console.log("PROBE at start", reports.allowed(), atStart)

export function Probe() {
  const [breaks, setBreaks] = useState(false)
  useEffect(() => {
    if (reports.allowed() === null) reports.answer("yes")
    setTimeout(() => void Promise.reject(new RangeError("secret of a promise")), 2000)
    setTimeout(() => console.log("PROBE after the promise", kept()), 3000)
    setTimeout(() => {
      if (atStart?.includes("TypeError")) setBreaks(true)
      else throw new TypeError("secret of a timer")
    }, 4000)
  }, [])
  if (breaks) throw new SyntaxError("secret of a screen")
  return null
}
