import { View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { Screen } from "../ui/Screen.tsx"
import { Text } from "../ui/Text.tsx"

export function Young() {
  const texts = useTexts()
  return (
    <Screen scene="shore" topHeight={464}>
      <View style={{ gap: 12 }}>
        <Text look="title" accessibilityRole="header">
          {texts.young.title}
        </Text>
        <Text look="lead" color="soft">
          {texts.young.text}
        </Text>
      </View>
    </Screen>
  )
}
