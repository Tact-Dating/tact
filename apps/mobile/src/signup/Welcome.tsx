import { useState } from "react"
import { Image, useWindowDimensions, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { useTexts } from "../texts/useTexts.ts"
import { LinkButton, MainButton } from "../ui/Button.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"

const ART = { width: 390, height: 380 }

export function Welcome({ onStart, onKnown }: { onStart: () => void; onKnown: () => void }) {
  const texts = useTexts()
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
            // Out of the flow, so that it never changes the room it is measured by.
            <View
              accessible={false}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={{
                position: "absolute",
                width: ART.width * scale,
                height: ART.height * scale,
              }}
            >
              <Image
                source={require("../../assets/welcome.png")}
                style={{ width: "100%", height: "100%" }}
              />
              <Note scale={scale} />
            </View>
          )}
        </View>
        <Text look={width < 360 ? "big" : "huge"} accessibilityRole="header">
          {texts.welcome.title}
        </Text>
        <Text look="lead" style={{ marginTop: 16, marginBottom: 20 }}>
          {texts.welcome.text}
        </Text>
        <MainButton label={texts.welcome.start} onPress={onStart} />
        <LinkButton label={texts.welcome.known} onPress={onKnown} style={{ alignSelf: "center" }} />
      </View>
    </View>
  )
}

/** The words on the empty paper note in the picture. */
function Note({ scale }: { scale: number }) {
  const { note } = useTexts().welcome
  const line = { fontSize: 24 * scale, lineHeight: 27 * scale, letterSpacing: 0 }
  return (
    <View
      style={{
        position: "absolute",
        left: 38 * scale,
        top: 267 * scale,
        width: 150 * scale,
        transform: [{ rotate: "-4deg" }],
      }}
    >
      <Text
        look="strong"
        allowFontScaling={false}
        style={{ fontSize: 14 * scale, lineHeight: 18 * scale }}
      >
        {note.title}
      </Text>
      <Text look="title" allowFontScaling={false} style={line}>
        {note.what}
      </Text>
      <Text look="title" allowFontScaling={false} style={line}>
        {note.when}
      </Text>
    </View>
  )
}
