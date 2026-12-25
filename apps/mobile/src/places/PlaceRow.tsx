import { MAX_PLACE_LENGTH } from "@tact/api"
import { useState } from "react"
import { Pressable, View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { PlainField } from "../ui/Field.tsx"
import { Close, Forward, Pin } from "../ui/icons.tsx"
import { useSurface } from "../ui/surface.tsx"
import { Text } from "../ui/Text.tsx"
import { hasMap } from "./hasMap.ts"
import { PlacePicker } from "./PlacePicker.tsx"
import type { PickedPlace } from "./pickedPlace.ts"

/** Where to meet. It opens the map, or is a field on a phone without one. */
export function PlaceRow({
  place,
  onChange,
}: {
  place: PickedPlace | null
  onChange: (place: PickedPlace | null) => void
}) {
  const { dates } = useTexts()
  const { field } = useSurface()
  const [picking, setPicking] = useState(false)
  if (!hasMap) {
    return (
      <PlainField
        accessibilityLabel={dates.place}
        value={place?.name ?? ""}
        onChangeText={(name) => onChange(name === "" ? null : { name, spot: null })}
        maxLength={MAX_PLACE_LENGTH}
        returnKeyType="done"
      />
    )
  }
  return (
    <View
      style={{
        minHeight: 48,
        flexDirection: "row",
        borderWidth: 1,
        borderColor: "#7D918F",
        borderRadius: 24,
        backgroundColor: field,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          place === null ? dates.pickPlace : `${place.name}, ${dates.changePlace}`
        }
        onPress={() => setPicking(true)}
        style={({ pressed }) => ({
          flex: 1,
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
          paddingLeft: 14,
          paddingRight: place === null ? 14 : 0,
          opacity: pressed ? 0.6 : 1,
        })}
      >
        <Pin size={24} />
        <Text numberOfLines={1} style={{ flex: 1 }}>
          {place?.name ?? dates.pickPlace}
        </Text>
        {place === null ? (
          <Forward />
        ) : (
          <Text look="label" style={{ fontSize: 15, textDecorationLine: "underline" }}>
            {dates.changePlace}
          </Text>
        )}
      </Pressable>
      {place !== null && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={dates.removePlace}
          onPress={() => onChange(null)}
          style={({ pressed }) => ({
            width: 46,
            alignItems: "center",
            justifyContent: "center",
            opacity: pressed ? 0.6 : 1,
          })}
        >
          <Close />
        </Pressable>
      )}
      {picking && (
        <PlacePicker
          place={place}
          onBack={() => setPicking(false)}
          onPick={(picked) => {
            onChange(picked)
            setPicking(false)
          }}
        />
      )}
    </View>
  )
}
