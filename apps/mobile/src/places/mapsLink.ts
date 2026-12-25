import type { Spot } from "@tact/api"
import { Linking, Platform } from "react-native"

const mapsLink = (name: string, { latitude, longitude }: Spot) => {
  const called = encodeURIComponent(name)
  const at = `${latitude},${longitude}`
  if (Platform.OS === "ios") return `https://maps.apple.com/?ll=${at}&q=${called}`
  // Brackets would end the name too early.
  if (Platform.OS === "android") return `geo:${at}?q=${at}(${called.replace(/[()]/g, "")})`
  return `https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}`
}

/** Opens the place in the app that this phone has for maps, which also knows the way. */
export const openInMaps = (name: string, spot: Spot) => {
  // Some phones have no such app.
  Linking.openURL(mapsLink(name, spot)).catch(() => undefined)
}
