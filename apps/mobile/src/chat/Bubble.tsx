import type { ReactNode } from "react"
import { View } from "react-native"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"
import { RECEIPT_ROOM, Receipt } from "./Receipt.tsx"
import type { Mark } from "./thread.ts"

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

/** At the end of the last line of a bubble. */
export const InCorner = ({ mark, bottom = 13 }: { mark: Mark | null; bottom?: number }) => (
  <View style={{ position: "absolute", right: 13, bottom }}>
    <Receipt mark={mark} />
  </View>
)

/** What someone said. Pale until the server has it. */
export function Bubble({
  mine = false,
  sent = true,
  mark,
  children,
}: {
  mine?: boolean
  sent?: boolean
  /** How far an own message got. Null while it is on its way. */
  mark?: Mark | null
  children: ReactNode
}) {
  return (
    <View style={[bubble(mine), { opacity: sent ? 1 : 0.55 }]}>
      <Text color={mine ? colors.white : colors.ink}>
        {children}
        {mark !== undefined && RECEIPT_ROOM}
      </Text>
      {mark !== undefined && <InCorner mark={mark} />}
    </View>
  )
}
