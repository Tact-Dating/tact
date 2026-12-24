import { useEffect, useState } from "react"
import { AccessibilityInfo } from "react-native"

/** Some people get dizzy from movement and turn it off in the phone's settings. */
export function useReducedMotion() {
  const [reduced, setReduced] = useState(false)
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduced)
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduced)
    return () => subscription.remove()
  }, [])
  return reduced
}
