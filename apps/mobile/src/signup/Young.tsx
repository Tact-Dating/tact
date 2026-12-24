import { View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { Screen } from "../ui/Screen.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"

export function Young() {
  const texts = useTexts()
  return (
    <Screen>
      <View style={{ gap: 14, marginTop: 14 }}>
        <Text look="huge" accessibilityRole="header">
          {texts.young.title}
        </Text>
        <Text look="lead" color={colors.soft}>
          {texts.young.text}
        </Text>
      </View>
    </Screen>
  )
}
