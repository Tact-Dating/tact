import { useRouter } from "expo-router"
import { View } from "react-native"
import { MainButton } from "../ui/Button.tsx"
import { CogButton } from "../ui/icons.tsx"
import { Screen } from "../ui/Screen.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"
import { leavingTexts } from "./leavingTexts.ts"

/** Stands in for the feed and chats after someone withdrew their consent. */
export function Hidden() {
  const router = useRouter()
  const texts = leavingTexts.hidden
  return (
    <Screen background={colors.lilac}>
      <View style={{ alignItems: "flex-end" }}>
        <CogButton label="Settings" onPress={() => router.push("/settings")} />
      </View>
      <View style={{ gap: 16 }}>
        <Text look="big" accessibilityRole="header">
          {texts.title}
        </Text>
        <Text look="lead">{texts.text}</Text>
        <MainButton label={texts.action} onPress={() => router.push("/consent")} />
      </View>
    </Screen>
  )
}
