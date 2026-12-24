import type { ReactNode } from "react"
import { View } from "react-native"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"

/** What someone said. Pale until the server has it. */
export function Bubble({
  mine = false,
  sent = true,
  children,
}: {
  mine?: boolean
  sent?: boolean
  children: ReactNode
}) {
  return (
    <View
      style={{
        alignSelf: mine ? "flex-end" : "flex-start",
        maxWidth: "78%",
        paddingVertical: 11,
        paddingHorizontal: 16,
        borderRadius: 20,
        [mine ? "borderBottomRightRadius" : "borderBottomLeftRadius"]: 6,
        backgroundColor: mine ? colors.burgundy : colors.bubble,
        opacity: sent ? 1 : 0.55,
      }}
    >
      <Text>{children}</Text>
    </View>
  )
}
