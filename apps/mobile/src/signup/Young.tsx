import { View } from "react-native"
import { Screen } from "../ui/Screen.tsx"
import { Text } from "../ui/Text.tsx"
import { night } from "../ui/theme.ts"

export function Young() {
  return (
    <Screen on="dark">
      <View style={{ gap: 16 }}>
        <Text look="big" color={night.text} accessibilityRole="header">
          Tact is for adults
        </Text>
        <Text look="lead" color={night.soft}>
          You need to be 18 to join, so we can't open an account for you. We don't keep the date you
          entered.
        </Text>
      </View>
    </Screen>
  )
}
