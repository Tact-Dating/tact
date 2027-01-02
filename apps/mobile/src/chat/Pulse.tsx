import { useEffect } from "react"
import { StyleSheet } from "react-native"
import Animated, {
  cancelAnimation,
  Easing,
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated"
import Svg, { Path } from "react-native-svg"
import { colors } from "../ui/theme.ts"
import { tornRound } from "../ui/torn.ts"
import { useReducedMotion } from "../ui/useReducedMotion.ts"

const SIZE = 112
const OUTER = tornRound(SIZE, 26, 1, 4)
const INNER = tornRound(SIZE, 22, 2, 5)

/** As loud as this, all of the paper is behind the button. */
const HIDDEN = -0.3
/** With less motion it stands still like this. */
const STILL = 0.4

/**
 * Round pieces of paper behind the record button, that grow with the voice. A camera doesn't say
 * how loud it is, so without a level they grow and shrink slowly.
 */
export function Pulse({
  level,
  runs,
  x,
  y,
  size,
}: {
  /** From 0 to 1. Null when nobody knows. */
  level: number | null
  /** False once the recording is finished. */
  runs: boolean
  /** Where the button is and how much it has grown. */
  x: SharedValue<number>
  y: SharedValue<number>
  size: SharedValue<number>
}) {
  const calm = useReducedMotion()
  const loud = useSharedValue(HIDDEN)
  const turn = useSharedValue(0)
  const breathes = level === null

  useEffect(() => {
    if (!runs) loud.set(withTiming(HIDDEN, { duration: 160 }))
    else if (calm) loud.set(STILL)
    else if (level !== null)
      // A little longer than until the next level, so that it never stops on the way.
      loud.set(withTiming(level, { duration: 140, easing: Easing.linear }))
  }, [level, runs, calm, loud])

  useEffect(() => {
    if (!runs || calm || !breathes) return
    loud.set(0.1)
    loud.set(
      withRepeat(withTiming(0.6, { duration: 1100, easing: Easing.inOut(Easing.ease) }), -1, true),
    )
  }, [breathes, runs, calm, loud])

  useEffect(() => {
    if (!runs || calm) return
    turn.set(0)
    turn.set(withRepeat(withTiming(360, { duration: 26_000, easing: Easing.linear }), -1))
    return () => cancelAnimation(turn)
  }, [runs, calm, turn])

  const outer = useAnimatedStyle(() => ({
    transform: [
      { translateX: x.get() },
      { translateY: y.get() },
      { scale: (size.get() / 1.25) * (0.6 + 0.38 * loud.get()) },
      { rotate: `${turn.get()}deg` },
    ],
  }))
  const inner = useAnimatedStyle(() => ({
    transform: [
      { translateX: x.get() },
      { translateY: y.get() },
      { scale: (size.get() / 1.25) * (0.56 + 0.24 * loud.get()) },
      { rotate: `${-turn.get()}deg` },
    ],
  }))
  return (
    <>
      <Animated.View style={[styles.paper, outer]}>
        <Svg width={SIZE} height={SIZE}>
          <Path d={OUTER} fill={colors.butter} />
        </Svg>
      </Animated.View>
      <Animated.View style={[styles.paper, inner]}>
        <Svg width={SIZE} height={SIZE}>
          <Path d={INNER} fill={colors.peach} />
        </Svg>
      </Animated.View>
    </>
  )
}

const styles = StyleSheet.create({
  // In the middle of the button, which is 48 wide.
  paper: {
    position: "absolute",
    left: (48 - SIZE) / 2,
    top: (48 - SIZE) / 2,
    width: SIZE,
    height: SIZE,
    pointerEvents: "none",
  },
})
