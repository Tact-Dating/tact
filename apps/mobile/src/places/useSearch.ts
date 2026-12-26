import { useAtomSet } from "@effect/atom-react"
import {
  type FoundPlace,
  MAX_SEARCH_LENGTH,
  MIN_SEARCH_LENGTH,
  type Spot,
  squareOf,
} from "@tact/api"
import { type RefObject, useEffect, useState } from "react"
import { TactApi } from "../api.ts"
import { useLanguage } from "../texts/useTexts.ts"

/** Asks only after a short pause, because each question counts. */
const PAUSE = 350

const NOTHING: ReadonlyArray<FoundPlace> = []

/** Finds places while someone types. `near` is the middle of the map. */
export const useSearch = (text: string, near: RefObject<Spot>) => {
  const language = useLanguage()
  const find = useAtomSet(TactApi.mutation("FindPlaces"), { mode: "promiseExit" })
  const [found, setFound] = useState(NOTHING)
  const wanted = text.trim().slice(0, MAX_SEARCH_LENGTH)
  const isLongEnough = wanted.length >= MIN_SEARCH_LENGTH

  useEffect(() => {
    if (!isLongEnough) return setFound(NOTHING)
    let isOld = false
    const ask = async () => {
      const { latitude, longitude } = near.current
      const square = squareOf(latitude, longitude)
      const exit = await find({ payload: { text: wanted, near: square, language } })
      return (exit._tag === "Success" && exit.value) || NOTHING
    }
    const timer = setTimeout(() => void ask().then((found) => !isOld && setFound(found)), PAUSE)
    return () => {
      isOld = true
      clearTimeout(timer)
    }
  }, [wanted, isLongEnough, language, find, near])

  return isLongEnough ? found : NOTHING
}
