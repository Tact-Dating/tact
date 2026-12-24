import { View } from "react-native"
import { Text } from "./Text.tsx"
import { colors } from "./theme.ts"

/** Stands where sign-up will be. */
export function SignIn() {
  return (
    <View
      style={{
        flex: 1,
        justifyContent: "center",
        padding: 32,
        backgroundColor: colors.sun,
        gap: 8,
      }}
    >
      <Text look="title">Tact</Text>
      <Text>Sign-in is coming.</Text>
    </View>
  )
}
