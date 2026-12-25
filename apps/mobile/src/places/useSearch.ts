import { useAtomSet } from "@effect/atom-react"
import { MAX_SEARCH_LENGTH, MIN_SEARCH_LENGTH, type Spot, squareOf } from "@tact/api"
import { type RefObject, useEffect, useState } from "react"
import { Platform } from "react-native"
import { TactApi } from "../api.ts"
import { useLanguage } from "../texts/useTexts.ts"
import { findOnPhone, type Suggestion } from "./findPlaces.ts"

/** Asks only after a short pause, because each question counts. */
const PAUSE = 350

/** iPhones search with Apple's map. The others ask our server first, which may be switched off. */
const ASKS_SERVER = Platform.OS !== "ios"

export interface Found {
  readonly places: ReadonlyArray<Suggestion>
  /** From our server. Whoever it asks wants to be named. */
  readonly fromServer: boolean
}
const NOTHING: Found = { places: [], fromServer: false }

/** Finds places while someone types. `near` is the middle of the map. */
export const useSearch = (text: string, near: RefObject<Spot>): Found => {
  const language = useLanguage()
  const find = useAtomSet(TactApi.mutation("FindPlaces"), { mode: "promiseExit" })
  const [found, setFound] = useState(NOTHING)
  const wanted = text.trim().slice(0, MAX_SEARCH_LENGTH)
  const isLongEnough = wanted.length >= MIN_SEARCH_LENGTH

  useEffect(() => {
    if (!isLongEnough) return setFound(NOTHING)
    let isOld = false
    const ask = async (): Promise<Found> => {
      const spot = near.current
      if (ASKS_SERVER) {
        const square = squareOf(spot.latitude, spot.longitude)
        const exit = await find({ payload: { text: wanted, near: square, language } })
        if (exit._tag === "Success" && exit.value !== null) {
          return { places: exit.value, fromServer: true }
        }
      }
      return { places: await findOnPhone(wanted, spot), fromServer: false }
    }
    const timer = setTimeout(() => void ask().then((found) => !isOld && setFound(found)), PAUSE)
    return () => {
      isOld = true
      clearTimeout(timer)
    }
  }, [wanted, isLongEnough, language, find, near])

  return isLongEnough ? found : NOTHING
}
