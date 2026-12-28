import type { ImagePickerAsset } from "expo-image-picker"
import { useEffect, useRef, useState } from "react"
import { pickPhotos } from "./addPhoto.ts"
import { latestOnly } from "./latestOnly.ts"

/** The window with the photos covers the screen by then, so nobody sees it begin. */
const COVERED_AFTER = 700
/** From the tap on, so it includes the time in which someone picks. */
const SLOW_AFTER = 8_000

/**
 * Lets someone pick photos. The window closes at once, but the phone may still have to load the
 * photo from iCloud or finish working on it, and doesn't say so. That can take minutes.
 */
export const usePickPhotos = () => {
  const [only] = useState(latestOnly)
  const [picking, setPicking] = useState(0)
  const [getting, setGetting] = useState<"no" | "yes" | "slowly">("no")
  const count = useRef(0)
  useEffect(() => {
    if (picking === 0) return
    const timers = [
      setTimeout(() => setGetting("yes"), COVERED_AFTER),
      setTimeout(() => setGetting("slowly"), SLOW_AFTER),
    ]
    return () => {
      for (const timer of timers) clearTimeout(timer)
      setGetting("no")
    }
  }, [picking])

  /** Null when they have opened the window again since. */
  const pick = (most: number): Promise<ReadonlyArray<ImagePickerAsset> | null> =>
    only(async () => {
      count.current += 1
      const mine = count.current
      setPicking(mine)
      try {
        return await pickPhotos(most)
      } finally {
        setPicking((now) => (now === mine ? 0 : now))
      }
    })
  return { pick, getting }
}
