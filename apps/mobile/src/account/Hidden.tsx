import { useRouter } from "expo-router"
import { View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { MainButton } from "../ui/Button.tsx"
import { CogButton } from "../ui/icons.tsx"
import { Screen } from "../ui/Screen.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"

/** Stands in for the feed and chats after someone withdrew their consent. */
export function Hidden() {
  const router = useRouter()
  const texts = useTexts()
  return (
    <Screen background={colors.lilac}>
      <View style={{ alignItems: "flex-end" }}>
        <CogButton label={texts.settings.title} onPress={() => router.push("/settings")} />
      </View>
      <View style={{ gap: 16 }}>
        <Text look="big" accessibilityRole="header">
          {texts.hidden.title}
        </Text>
        <Text look="lead">{texts.hidden.text}</Text>
        <MainButton label={texts.hidden.action} onPress={() => router.push("/consent")} />
      </View>
    </Screen>
  )
}
