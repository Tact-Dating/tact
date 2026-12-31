import { type StyleProp, View, type ViewStyle } from "react-native"
import Animated from "react-native-reanimated"
import Svg, { Path } from "react-native-svg"
import { timeText } from "../dates/days.ts"
import { useTexts } from "../texts/useTexts.ts"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"
import type { Mark } from "./thread.ts"

const HEIGHT = 12
const WIDTH = 20

/** The second tick stands a little to the right, and is there alone when there is only one. */
const FIRST = "M1.500 6.500l3.500 3.500l7.500 -8"
const SECOND = "M7.500 6.500l3.500 3.500l7.500 -8"

/** So that a new tick doesn't jump into the chat. */
const GENTLY = { transitionProperty: "opacity", transitionDuration: 280 } as const

/** Takes the end of the last line, so that no word gets under the time and the ticks. */
export const stampRoom = (mine: boolean) => ` ${"\u00a0".repeat(mine ? 15 : 9)}`

/** When a message was sent, and with `mark` how far it got. */
export function Stamp({
  at,
  mark,
  style,
}: {
  /** Null until the server has it. */
  at: number | null
  /** Only for own messages. Null while there is nothing to say. */
  mark?: Mark | null
  style?: StyleProp<ViewStyle>
}) {
  return (
    <View
      style={[{ flexDirection: "row", alignItems: "center", gap: 4, pointerEvents: "none" }, style]}
    >
      <Animated.View style={[GENTLY, { opacity: at === null ? 0 : 1 }]}>
        <Text color="soft" style={{ fontSize: 12, lineHeight: 16, fontVariant: ["tabular-nums"] }}>
          {at === null ? "" : timeText(at)}
        </Text>
      </Animated.View>
      {mark !== undefined && <Receipt mark={mark} />}
    </View>
  )
}

/**
 * One tick: the server has the message. Two: the other person's phone knows about it. Two yellow
 * ones: it was on their screen. Always on something dark, and it takes its room from the start.
 */
export function Receipt({ mark }: { mark: Mark | null }) {
  const texts = useTexts().receipts
  return (
    <View
      accessible={mark !== null}
      {...(mark !== null && { accessibilityRole: "image", accessibilityLabel: texts[mark] })}
      style={{ width: WIDTH, height: HEIGHT, pointerEvents: "none" }}
    >
      <Ticks on={mark === "sent" || mark === "arrived"} two={mark === "arrived"} />
      <Ticks on={mark === "read"} two color={colors.butter} />
    </View>
  )
}

function Ticks({ on, two, color = colors.white }: { on: boolean; two: boolean; color?: string }) {
  // The white ones stay behind, so that they don't draw the eye.
  const opacity = !on ? 0 : color === colors.white ? 0.65 : 1
  return (
    <Animated.View style={[{ position: "absolute" }, GENTLY, { opacity }]}>
      <Svg width={WIDTH} height={HEIGHT} viewBox={`0 0 ${WIDTH} ${HEIGHT}`}>
        <Path
          d={two ? FIRST + SECOND : SECOND}
          fill="none"
          stroke={color}
          strokeWidth={1.7}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    </Animated.View>
  )
}
