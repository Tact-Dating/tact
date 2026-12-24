import { useRouter } from "expo-router"
import { View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { MainButton } from "../ui/Button.tsx"
import { PictureButton } from "../ui/icons.tsx"
import { Screen, ScreenCorner } from "../ui/Screen.tsx"
import { Text } from "../ui/Text.tsx"

/** Stands in for the feed and chats after someone withdrew their consent. */
export function Hidden() {
  const router = useRouter()
  const texts = useTexts()
  return (
    <ScreenCorner
      value={
        <PictureButton
          icon="cog"
          label={texts.settings.title}
          onPress={() => router.push("/settings")}
        />
      }
    >
      <Screen scene="night" surface="night" topHeight={360}>
        <View style={{ gap: 14 }}>
          <Text look="title" accessibilityRole="header">
            {texts.hidden.title}
          </Text>
          <Text look="lead" color="soft">
            {texts.hidden.text}
          </Text>
        </View>
        <MainButton label={texts.hidden.action} onPress={() => router.push("/consent")} />
      </Screen>
    </ScreenCorner>
  )
}
