import type { ReactNode } from "react"
import { StyleSheet, View } from "react-native"
import { usePanGesture } from "react-native-gesture-handler"
import Animated, {
  Easing,
  ReduceMotion,
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated"
import { timeText } from "../dates/days.ts"
import { Text } from "../ui/Text.tsx"

/** So far own messages move, and then the times stand next to all of them. */
const ROOM = 60
/** Farther than this to the left, a finger pulls. Before that far up or down, it scrolls. */
const PULLS = 14
const BACK = {
  duration: 220,
  easing: Easing.out(Easing.cubic),
  // It only goes back to where it was.
  reduceMotion: ReduceMotion.Never,
}

/** A finger that pulls the chat to the left. The times stay for as long as it is down. */
export function usePull() {
  const pulled = useSharedValue(0)
  /** Where the finger was when it began to pull. */
  const from = useSharedValue(0)
  const gesture = usePanGesture({
    maxPointers: 1,
    activeOffsetX: -PULLS,
    failOffsetX: PULLS,
    failOffsetY: [-PULLS, PULLS],
    onActivate: ({ absoluteX }) => {
      "worklet"
      from.set(absoluteX)
    },
    onUpdate: ({ absoluteX }) => {
      "worklet"
      pulled.set(Math.min(ROOM, Math.max(0, from.get() - absoluteX)))
    },
    onDeactivate: () => {
      "worklet"
      pulled.set(withTiming(0, BACK))
    },
  })
  return { gesture, pulled }
}

/** A message, and past the edge of the screen when it was sent. */
export function Timed({
  at,
  mine,
  pulled,
  children,
}: {
  /** Null until the server has it. */
  at: number | null
  mine: boolean
  pulled: SharedValue<number>
  children: ReactNode
}) {
  // What the other person sent leaves enough room next to it.
  const moved = useAnimatedStyle(() => ({
    transform: [{ translateX: mine ? -pulled.get() : 0 }],
  }))
  const comes = useAnimatedStyle(() => ({ transform: [{ translateX: ROOM - pulled.get() }] }))
  return (
    <View>
      <Animated.View style={moved}>{children}</Animated.View>
      {at !== null && (
        <Animated.View style={[styles.time, comes]}>
          <Text
            color="soft"
            style={{ fontSize: 12, lineHeight: 16, fontVariant: ["tabular-nums"] }}
          >
            {timeText(at)}
          </Text>
        </Animated.View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  time: {
    position: "absolute",
    right: 0,
    top: 0,
    bottom: 0,
    justifyContent: "center",
    pointerEvents: "none",
  },
})
