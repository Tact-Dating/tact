import { Camera, Map as LibreMap } from "@maplibre/maplibre-react-native"
import { useState } from "react"
import { mapStyle } from "../places/mapStyle.ts"
import { Pressable, View } from "react-native"
import { PlacePicker } from "../places/PlacePicker.tsx"
import type { PickedPlace } from "../places/pickedPlace.ts"
import { PlaceView } from "../places/PlaceView.tsx"
import { Text } from "../ui/Text.tsx"

const without = (drop: (id: any) => boolean) => ({ ...mapStyle, layers: mapStyle.layers.filter((l) => !drop(l)) })
const plainText = {
  ...mapStyle,
  layers: mapStyle.layers.map((l: any) =>
    l.type === "symbol" ? { ...l, layout: { ...l.layout, "text-field": ["get", "name"] } } : l,
  ),
}
const VARIANTS: Record<string, any> = {
  liberty: "https://tiles.openfreemap.org/styles/liberty",
  ours: mapStyle,
  oursSurface: mapStyle,
  noBelow: without((l) => String(l.id).endsWith("Below")),
  plainText,
}
export function TryMap() {
  const [variant, setVariant] = useState<string | null>(null)
  if (variant !== null)
    return (
      <View style={{ flex: 1 }}>
        <LibreMap
          key={variant}
          style={{ flex: 1 }}
          mapStyle={VARIANTS[variant]}
          androidView={variant === "oursSurface" ? "surface" : "texture"}
        >
          <Camera initialViewState={{ center: [21.0199, 52.2402], zoom: 15.5 }} />
        </LibreMap>
        <Pressable accessibilityRole="button" onPress={() => setVariant(null)} style={{ padding: 40 }}>
          <Text>Leave this</Text>
        </Pressable>
      </View>
    )
  return (
    <View style={{ flex: 1 }}>
      <View style={{ paddingTop: 60 }}>
        {Object.keys(VARIANTS).map((each) => (
          <Pressable key={each} accessibilityRole="button" onPress={() => setVariant(each)} style={{ padding: 14 }}>
            <Text>{`Variant ${each}.`}</Text>
          </Pressable>
        ))}
      </View>
      <TryPicker />
    </View>
  )
}
function TryPicker() {
  const [at, setAt] = useState<"start" | "pick" | "view">("start")
  const [place, setPlace] = useState<PickedPlace | null>(null)
  return (
    <View style={{ flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: "#333" }}>
      <Pressable accessibilityRole="button" onPress={() => setAt("pick")} style={{ padding: 30 }}>
        <Text>{`Try picking ${JSON.stringify(place)}`}</Text>
      </Pressable>
      {place?.spot && (
        <Pressable accessibilityRole="button" onPress={() => setAt("view")} style={{ padding: 30 }}>
          <Text>Try viewing</Text>
        </Pressable>
      )}
      {at === "pick" && (
        <PlacePicker
          place={place}
          onBack={() => setAt("start")}
          onPick={(picked) => {
            setPlace(picked)
            setAt("start")
          }}
        />
      )}
      {at === "view" && place?.spot && (
        <PlaceView
          date={{ place: place.name, startsAt: Date.now() + 9e7 } as never}
          spot={place.spot}
          onBack={() => setAt("start")}
        />
      )}
    </View>
  )
}
