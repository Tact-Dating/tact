import type { ChatDate } from "@tact/api"
import { Pressable, type StyleProp, type ViewStyle } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { MainButton } from "../ui/Button.tsx"
import { Pin } from "../ui/icons.tsx"
import { Text } from "../ui/Text.tsx"
import { hasMap } from "./hasMap.ts"
import { openInMaps } from "./mapsLink.ts"

/** Shows where the place of a date is: in Tact, or in the phone's own maps if Tact can't. */
export function PlaceLink({
  date: { place, spot },
  onMap,
  main = false,
  style,
}: {
  date: Pick<ChatDate, "place" | "spot">
  /** Opens `PlaceView`. */
  onMap: () => void
  /** As the button of a sheet. */
  main?: boolean
  style?: StyleProp<ViewStyle>
}) {
  const { dates } = useTexts()
  if (place === "" && spot === null) return null
  const [label, onPress] =
    spot === null
      ? [dates.findInMaps, () => openInMaps(place, null)]
      : hasMap
        ? [dates.seeOnMap, onMap]
        : [dates.openMaps, () => openInMaps(place, spot)]
  if (main) return <MainButton label={label} onPress={onPress} />
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        {
          minHeight: 44,
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          opacity: pressed ? 0.6 : 1,
        },
        style,
      ]}
    >
      <Pin size={20} />
      <Text look="label" style={{ fontSize: 15, textDecorationLine: "underline" }}>
        {label}
      </Text>
    </Pressable>
  )
}
