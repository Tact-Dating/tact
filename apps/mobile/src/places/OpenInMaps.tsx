import type { Spot } from "@tact/api"
import { type ReactNode, useState } from "react"
import { Linking, Platform } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { SecondButton } from "../ui/Button.tsx"
import { BottomSheet } from "../ui/Sheet.tsx"
import { Text } from "../ui/Text.tsx"
import { anyMaps, appleMaps, googleMaps, openStreetMap } from "./mapsLinks.ts"

const follow = (link: string) => {
  // Some phones have no such app.
  Linking.openURL(link).catch(() => undefined)
}

/** iPhones only answer for apps that app.json names. */
const hasGoogleMaps = () => Linking.canOpenURL("comgooglemaps://").catch(() => false)

/**
 * Opens a place in the phone's own app for maps, which also knows the way. Android asks which
 * one by itself. iPhones don't, so people who have Google Maps too are asked here.
 */
export function OpenInMaps({
  name,
  spot,
  children,
}: {
  name: string
  spot: Spot
  /** What opens it. */
  children: (open: () => void) => ReactNode
}) {
  const texts = useTexts()
  const [asks, setAsks] = useState(false)
  const open = async () => {
    if (Platform.OS === "android") return follow(anyMaps(name, spot))
    if (Platform.OS !== "ios") return follow(openStreetMap(spot))
    if (await hasGoogleMaps()) return setAsks(true)
    follow(appleMaps(name, spot, Number.parseFloat(Platform.Version)))
  }
  const pick = (link: string) => () => {
    setAsks(false)
    follow(link)
  }
  return (
    <>
      {children(() => void open())}
      {asks && (
        <BottomSheet close={texts.dates.back} onClose={() => setAsks(false)}>
          <Text look="step" accessibilityRole="header" style={{ marginBottom: 14 }}>
            {texts.dates.openMaps}
          </Text>
          <SecondButton
            label="Apple Maps"
            onPress={pick(appleMaps(name, spot, Number.parseFloat(String(Platform.Version))))}
          />
          <SecondButton label="Google Maps" onPress={pick(googleMaps(spot))} />
        </BottomSheet>
      )}
    </>
  )
}
