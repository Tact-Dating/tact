import type { Spot } from "@tact/api"
import * as Location from "expo-location"
import { useState } from "react"
import { amThere, isExact, type Look } from "./amThere.ts"

/** Inside a building it can take a phone long, or forever. */
const AT_MOST = 15_000

/** Asks for the exact place if the phone lets us. */
export const askExact = async () => {
  const now = await Location.getForegroundPermissionsAsync()
  if (isExact(now)) return true
  // iPhones ask only once. Android asks again when it shares the place only roughly.
  return now.canAskAgain && isExact(await Location.requestForegroundPermissionsAsync())
}

const look = async (spot: Spot): Promise<Look> => {
  if (!(await askExact())) return "notAllowed"
  const late = new Promise<null>((resolve) => setTimeout(() => resolve(null), AT_MOST))
  const found = await Promise.race([
    Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Highest }),
    late,
  ])
  return found === null ? "notSure" : amThere(spot, found)
}

/**
 * Looks once where the phone is, when someone taps "I'm here". Where that is stays in here. `onHere` runs only if it is the place of the date.
 */
export const useImHere = (spot: Spot, onHere: () => void) => {
  const [looking, setLooking] = useState(false)
  const [problem, setProblem] = useState<Exclude<Look, "here"> | null>(null)
  const tap = async () => {
    setLooking(true)
    const seen = await look(spot).catch(() => "notSure" as const)
    setLooking(false)
    setProblem(seen === "here" ? null : seen)
    if (seen === "here") onHere()
  }
  return { looking, problem, tap }
}
