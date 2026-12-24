import { View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { Screen } from "../ui/Screen.tsx"
import { Text } from "../ui/Text.tsx"
import { night } from "../ui/theme.ts"

export function Young() {
  const texts = useTexts()
  return (
    <Screen on="dark">
      <View style={{ gap: 16 }}>
        <Text look="big" color={night.text} accessibilityRole="header">
          {texts.young.title}
        </Text>
        <Text look="lead" color={night.soft}>
          {texts.young.text}
        </Text>
      </View>
    </Screen>
  )
}
