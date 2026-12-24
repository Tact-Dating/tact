import { useEffect, useState } from "react"

/**
 * The current time, refreshed often enough to count down minutes. It is read
 * again when `about` changes, so that a new end is never compared with an old time.
 */
export const useNow = (about?: unknown) => {
  const [now, setNow] = useState(() => Date.now())
  // biome-ignore lint/correctness/useExhaustiveDependencies: `about` only starts it again
  useEffect(() => {
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), 5_000)
    return () => clearInterval(timer)
  }, [about])
  return now
}
