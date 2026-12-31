import type { ReactNode } from "react"
import { View } from "react-native"
import { On } from "../ui/surface.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"
import { Stamp, stampRoom } from "./Receipt.tsx"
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
export const InCorner = ({
  bottom = 10,
  ...stamp
}: {
  at: number | null
  mark?: Mark | null
  bottom?: number
}) => <Stamp {...stamp} style={{ position: "absolute", right: 13, bottom }} />

/** What someone said. Pale until the server has it. */
export function Bubble({
  mine = false,
  at,
  mark,
  children,
}: {
  mine?: boolean
  /** When it was sent. Null until the server has it, and left out for what nobody sent. */
  at?: number | null
  /** How far an own message got. Null while it is on its way. */
  mark?: Mark | null
  children: ReactNode
}) {
  return (
    <On surface={mine ? "pine" : "mint"}>
      <View style={[bubble(mine), { opacity: at === null ? 0.55 : 1 }]}>
        <Text color={mine ? colors.white : colors.ink}>
          {children}
          {at !== undefined && stampRoom(mark !== undefined)}
        </Text>
        {at !== undefined && <InCorner at={at} {...(mark !== undefined && { mark })} />}
      </View>
    </On>
  )
}
