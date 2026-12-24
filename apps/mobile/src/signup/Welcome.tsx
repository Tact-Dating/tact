import { useState } from "react"
import { Image, useWindowDimensions, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { LinkButton, MainButton } from "../ui/Button.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"

const ART = { width: 390, height: 380 }

export function Welcome({ onStart, onKnown }: { onStart: () => void; onKnown: () => void }) {
  const insets = useSafeAreaInsets()
  const { width } = useWindowDimensions()
  // The picture takes the room that the words leave. On the smallest phones that
  // is too little to see anything, so it stays away.
  const [room, setRoom] = useState(0)
  const scale = Math.min(1, room / ART.height, width / ART.width)
  return (
    <View style={{ flex: 1, backgroundColor: colors.sun, overflow: "hidden" }}>
      <Image
        source={require("../../assets/tide.png")}
        resizeMode="cover"
        accessible={false}
        style={{ position: "absolute", width: "100%", height: "100%" }}
      />
      <View
        style={{
          flex: 1,
          width: "100%",
          maxWidth: 480,
          alignSelf: "center",
          paddingTop: insets.top + 14,
          paddingBottom: Math.max(insets.bottom + 4, 20),
          paddingHorizontal: 28,
        }}
      >
        <Image
          source={require("../../assets/wordmark.png")}
          accessibilityLabel="Tact"
          style={{ width: 168, height: 68, marginLeft: -6 }}
        />
        <View
          onLayout={({ nativeEvent }) => setRoom(nativeEvent.layout.height)}
          style={{ flex: 1, alignItems: "center", justifyContent: "center" }}
        >
          {scale > 0.4 && (
            <Image
              source={require("../../assets/welcome.png")}
              accessible={false}
              // Out of the flow, so that it never changes the room it is measured by.
              style={{
                position: "absolute",
                width: ART.width * scale,
                height: ART.height * scale,
              }}
            />
          )}
        </View>
        <Text look={width < 360 ? "big" : "huge"} accessibilityRole="header">
          Less ghosting. More actual dates.
        </Text>
        <Text look="lead" style={{ marginTop: 16, marginBottom: 20 }}>
          Agree on a date and your chat stays open. Not a match? You say goodbye.
        </Text>
        <MainButton label="Get started" onPress={onStart} />
        <LinkButton
          label="I already have an account"
          onPress={onKnown}
          style={{ alignSelf: "center" }}
        />
      </View>
    </View>
  )
}
