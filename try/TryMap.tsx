import { useState } from "react"
import { Pressable, View } from "react-native"
import { PlacePicker } from "../places/PlacePicker.tsx"
import type { PickedPlace } from "../places/pickedPlace.ts"
import { PlaceView } from "../places/PlaceView.tsx"
import { Text } from "../ui/Text.tsx"

export function TryMap() {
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
