import { useAtomSet } from "@effect/atom-react"
import { MAX_SEARCH_LENGTH, MIN_SEARCH_LENGTH, type Spot, squareOf } from "@tact/api"
import * as Crypto from "expo-crypto"
import { type RefObject, useEffect, useRef, useState } from "react"
import { Platform } from "react-native"
import { TactApi } from "../api.ts"
import { useLanguage } from "../texts/useTexts.ts"
import { findOnPhone, type Suggestion } from "./findPlaces.ts"

/** Asks only after a short pause, because each question can cost something. */
const PAUSE = 350

/** iPhones search with Apple's map. The others ask our server first, which may be switched off. */
const ASKS_SERVER = Platform.OS !== "ios"

/** Finds places while someone types. `near` is the middle of the map. */
export const useSearch = (text: string, near: RefObject<Spot>) => {
  const language = useLanguage()
  const find = useAtomSet(TactApi.mutation("FindPlaces"), { mode: "promiseExit" })
  const openPlace = useAtomSet(TactApi.mutation("OpenPlace"), { mode: "promiseExit" })
  /** Google counts everything up to a pick as one. */
  const search = useRef<string | null>(null)
  const [found, setFound] = useState<ReadonlyArray<Suggestion>>([])
  const wanted = text.trim().slice(0, MAX_SEARCH_LENGTH)
  const isLongEnough = wanted.length >= MIN_SEARCH_LENGTH

  useEffect(() => {
    if (!isLongEnough) return setFound([])
    let isOld = false
    const ask = async () => {
      const spot = near.current
      if (ASKS_SERVER) {
        search.current ??= Crypto.randomUUID()
        const exit = await find({
          payload: {
            text: wanted,
            near: squareOf(spot.latitude, spot.longitude),
            language,
            search: search.current,
          },
        })
        if (exit._tag === "Success" && exit.value !== null) {
          return exit.value.map(({ id, ...place }) => ({ key: id, ...place, spot: null }))
        }
      }
      return findOnPhone(wanted, spot)
    }
    const timer = setTimeout(() => void ask().then((places) => !isOld && setFound(places)), PAUSE)
    return () => {
      isOld = true
      clearTimeout(timer)
    }
  }, [wanted, isLongEnough, language, find, near])

  /** Where it is. Null when that can't be found out, and then only its name is left. */
  const open = async ({ key, spot }: Suggestion) => {
    if (spot !== null || search.current === null) return spot
    const exit = await openPlace({ payload: { id: key, search: search.current } })
    search.current = null
    return exit._tag === "Success" ? exit.value : null
  }
  return { found: isLongEnough ? found : [], open }
}
