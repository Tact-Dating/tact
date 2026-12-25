import { useAtomSet } from "@effect/atom-react"
import { type Feed, type Square, squareOf } from "@tact/api"
import * as Location from "expo-location"
import { useFocusEffect } from "expo-router"
import { useCallback, useRef, useState } from "react"
import { Linking } from "react-native"
import { FEED_KEY, TactApi } from "../api.ts"
import { useOnReturn } from "../useOnReturn.ts"

/** Null when the phone doesn't know either. The exact place never leaves this function. */
const findSquare = async (): Promise<Square | null> => {
  try {
    const known = await Location.getLastKnownPositionAsync({ maxAge: 10 * 60_000 })
    const { coords } =
      known ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }))
    return squareOf(coords.latitude, coords.longitude)
  } catch {
    return null
  }
}

/**
 * Keeps the server up to date about roughly where someone is, only while the feed
 * is open. The last `feed` says what the server knows. It is null before the first one.
 */
export const useLocation = (feed: Pick<Feed, "hasLocation" | "square"> | null) => {
  const hasLocation = feed?.hasLocation ?? null
  const known = feed?.square ?? null
  const send = useAtomSet(TactApi.mutation("SetSquare"), { mode: "promiseExit" })
  const [permission, setPermission] = useState<Location.LocationPermissionResponse | null>(null)
  const sent = useRef<Square | null>(null)

  const use = useCallback(
    async (now: Location.LocationPermissionResponse): Promise<boolean> => {
      setPermission(now)
      if (!now.granted) {
        // They took it back in the phone's settings.
        if (hasLocation) await send({ payload: { square: null }, reactivityKeys: [FEED_KEY] })
        sent.current = null
        return false
      }
      const square = await findSquare()
      if (square === null) return false
      const { north, east } = sent.current ?? known ?? {}
      if (hasLocation && square.north === north && square.east === east) return true
      const exit = await send({ payload: { square }, reactivityKeys: [FEED_KEY] })
      if (exit._tag !== "Success") return false
      sent.current = square
      return true
    },
    [hasLocation, known, send],
  )

  const look = useCallback(() => {
    if (hasLocation === null) return
    void Location.getForegroundPermissionsAsync().then(use, () => undefined)
  }, [hasLocation, use])
  useFocusEffect(look)
  useOnReturn(look)

  /** Opens the phone's own question, or its settings once it doesn't ask any more. False without a place. */
  const ask = useCallback(async () => {
    const now = await Location.getForegroundPermissionsAsync().catch(() => null)
    if (now === null) return false
    if (now.granted || now.canAskAgain) {
      return use(now.granted ? now : await Location.requestForegroundPermissionsAsync())
    }
    await Linking.openSettings()
    return false
  }, [use])

  return { ask, invites: hasLocation === false && permission?.status === "undetermined" }
}
