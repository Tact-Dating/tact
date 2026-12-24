import type { ReactNode } from "react"
import { View } from "react-native"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"

/** Where a message stands, and what it is made of. */
export const bubble = (mine: boolean) =>
  ({
    alignSelf: mine ? "flex-end" : "flex-start",
    maxWidth: "78%",
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 20,
    [mine ? "borderBottomRightRadius" : "borderBottomLeftRadius"]: 6,
    backgroundColor: mine ? colors.pine : colors.mint,
  }) as const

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
    <View style={[bubble(mine), { opacity: sent ? 1 : 0.55 }]}>
      <Text color={mine ? colors.white : colors.ink}>{children}</Text>
    </View>
  )
}
