import { useState } from "react"
import { Image, useWindowDimensions, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { useTexts } from "../texts/useTexts.ts"
import { LinkButton, MainButton } from "../ui/Button.tsx"
import { Photo } from "../ui/Photo.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"

/** How far the photo goes on behind the title, where it is almost dark. */
const OVERLAP = 60

export function Welcome({ onStart, onKnown }: { onStart: () => void; onKnown: () => void }) {
  const texts = useTexts()
  const insets = useSafeAreaInsets()
  const { width } = useWindowDimensions()
  // The photo takes the room that the words leave.
  const [wordsAt, setWordsAt] = useState(0)
  return (
    <View style={{ flex: 1, backgroundColor: colors.ground }}>
      {wordsAt > 0 && <Photo height={wordsAt + OVERLAP} />}
      <Image
        source={require("../../assets/wordmark.png")}
        accessibilityLabel="Tact"
        style={{
          position: "absolute",
          top: insets.top + 20,
          alignSelf: "center",
          width: 136,
          height: 56,
        }}
      />
      <View style={{ flex: 1 }} />
      <View
        onLayout={({ nativeEvent }) => setWordsAt(nativeEvent.layout.y)}
        style={{
          width: "100%",
          maxWidth: 480,
          alignSelf: "center",
          paddingBottom: Math.max(insets.bottom + 4, 18),
          paddingHorizontal: 24,
        }}
      >
        <Text
          look={width < 360 ? "title" : "huge"}
          accessibilityRole="header"
          style={{ textAlign: "center", marginBottom: 32 }}
        >
          {texts.welcome.title}
        </Text>
        <MainButton label={texts.welcome.start} onPress={onStart} />
        <LinkButton
          label={texts.welcome.known}
          onPress={onKnown}
          style={{ alignSelf: "center", marginTop: 6 }}
        />
      </View>
    </View>
  )
}
