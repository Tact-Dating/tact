import type { StyleProp, ViewStyle } from "react-native"
import { View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { NoInternet, WaitClock } from "../ui/icons.tsx"
import { type Color, useColor } from "../ui/surface.tsx"
import { Text } from "../ui/Text.tsx"
import { useAway } from "./useReach.ts"

/** A small clock, and when something goes on. Stands right where it was done. */
export function WaitsNote({
  text,
  color = "soft",
  strong = false,
  style,
}: {
  /** Missing where something is sent. */
  text?: string
  color?: Color
  strong?: boolean
  style?: StyleProp<ViewStyle>
}) {
  const { offline } = useTexts()
  const away = useAway()
  const ink = useColor(color)
  const words = text ?? (away && offline.sends[away])
  if (!words) return null
  return (
    <View
      accessible
      accessibilityLabel={words}
      accessibilityLiveRegion="polite"
      style={[{ flexDirection: "row", gap: 6 }, style]}
    >
      <View style={{ height: 20, justifyContent: "center" }}>
        <WaitClock color={ink} />
      </View>
      <Text
        look={strong ? "label" : "small"}
        color={color}
        style={{ flexShrink: 1, ...(strong && { fontSize: 15, lineHeight: 20 }) }}
      >
        {words}
      </Text>
    </View>
  )
}

/**
 * For a button that does nothing without internet. It can't be pressed then, and `note`
 * stands over it and says why.
 */
export const useNeedsInternet = (text?: string) => {
  const { offline } = useTexts()
  const away = useAway()
  const words = away === "down" ? `${offline.down}. ${offline.downOther}` : (text ?? offline.needs)
  return { blocked: away !== null, note: away && <Needs text={words} /> }
}

const Needs = ({ text }: { text: string }) => (
  <View
    accessible
    accessibilityLabel={text}
    accessibilityLiveRegion="polite"
    style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
  >
    <NoInternet color={useColor("text")} />
    <Text look="label" style={{ flex: 1, fontSize: 15, lineHeight: 21 }}>
      {text}
    </Text>
  </View>
)
