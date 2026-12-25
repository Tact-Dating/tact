import { useState } from "react"
import { Image, useWindowDimensions, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { useTexts } from "../texts/useTexts.ts"
import { LinkButton, MainButton } from "../ui/Button.tsx"
import { Clock } from "../ui/Clock.tsx"
import { Scene } from "../ui/Scene.tsx"
import { On } from "../ui/surface.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"

/** How far the picture goes on behind the title. It is only the plain ground there. */
const OVERLAP = 4

export function Welcome({
  onStart,
  onInvited,
  onKnown,
}: {
  onStart: () => void
  onInvited: () => void
  onKnown: () => void
}) {
  const texts = useTexts()
  const insets = useSafeAreaInsets()
  const { width, height } = useWindowDimensions()
  // On a small phone it would lie on the heads of the two people.
  const name = height < 700 ? 130 : 210
  // The picture takes the room that the words leave.
  const [wordsAt, setWordsAt] = useState(0)
  return (
    <On surface="pine">
      <Clock color="dark" />
      <View style={{ flex: 1, backgroundColor: colors.pine }}>
        {wordsAt > 0 && (
          <View style={{ position: "absolute", left: 0, right: 0, height: wordsAt + OVERLAP }}>
            <Scene name="welcome" position="bottom" />
          </View>
        )}
        <Image
          source={require("../../assets/wordmark.png")}
          accessibilityLabel="Tact"
          style={{
            position: "absolute",
            top: insets.top,
            left: 11,
            width: name,
            height: (name * 136) / 306,
          }}
        />
        <View style={{ flex: 1 }} />
        <View
          onLayout={({ nativeEvent }) => setWordsAt(nativeEvent.layout.y)}
          style={{
            width: "100%",
            maxWidth: 480,
            alignSelf: "center",
            paddingBottom: Math.max(insets.bottom + 2, 18),
            paddingHorizontal: 24,
          }}
        >
          <Text look={width < 360 ? "title" : "huge"} accessibilityRole="header">
            {texts.welcome.title}
          </Text>
          <Text look="lead" color="soft" style={{ marginTop: 12, marginBottom: 24 }}>
            {texts.welcome.text}
          </Text>
          <MainButton label={texts.welcome.start} onPress={onStart} />
          <View
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              justifyContent: "space-between",
              marginTop: 4,
              marginHorizontal: -8,
            }}
          >
            <LinkButton label={texts.invite.have} onPress={onInvited} />
            <LinkButton label={texts.welcome.known} onPress={onKnown} />
          </View>
        </View>
      </View>
    </On>
  )
}
