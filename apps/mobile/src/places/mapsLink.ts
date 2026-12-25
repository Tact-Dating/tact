import type { Spot } from "@tact/api"
import { Platform } from "react-native"

/** Opens the place in the app that this phone has for maps, which also knows the way. */
export const mapsLink = (name: string, { latitude, longitude }: Spot) => {
  const at = `${latitude},${longitude}`
  const called = encodeURIComponent(name)
  if (Platform.OS === "ios") return `https://maps.apple.com/?ll=${at}&q=${called}`
  // Brackets would end the name too early.
  if (Platform.OS === "android") return `geo:${at}?q=${at}(${called.replace(/[()]/g, "")})`
  return `https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}`
}
