import { useEffect, useState } from "react"

/** Counts down to 0 from the moment the component appears. */
export const useSecondsLeft = (from: number): number => {
  const [left, setLeft] = useState(from)
  useEffect(() => {
    if (left === 0) return
    const timer = setTimeout(() => setLeft(left - 1), 1000)
    return () => clearTimeout(timer)
  }, [left])
  return left
}
