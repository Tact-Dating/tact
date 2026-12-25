import type { Spot } from "@tact/api"
import { Linking, Platform } from "react-native"

/** Without a spot, the maps app looks for the name. */
const mapsLink = (name: string, spot: Spot | null) => {
  const called = encodeURIComponent(name)
  if (spot === null) {
    if (Platform.OS === "ios") return `https://maps.apple.com/?q=${called}`
    if (Platform.OS === "android") return `geo:0,0?q=${called}`
    return `https://www.openstreetmap.org/search?query=${called}`
  }
  const { latitude, longitude } = spot
  const at = `${latitude},${longitude}`
  if (Platform.OS === "ios") return `https://maps.apple.com/?ll=${at}&q=${called}`
  // Brackets would end the name too early.
  if (Platform.OS === "android") return `geo:${at}?q=${at}(${called.replace(/[()]/g, "")})`
  return `https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}`
}

/** Opens the place in the app that this phone has for maps, which also knows the way. */
export const openInMaps = (name: string, spot: Spot | null) => {
  // Some phones have no such app.
  Linking.openURL(mapsLink(name, spot)).catch(() => undefined)
}
