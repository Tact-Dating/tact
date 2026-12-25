import { useEffect } from "react"
import { StyleSheet } from "react-native"
import Animated, {
  Easing,
  useAnimatedProps,
  useSharedValue,
  withTiming,
} from "react-native-reanimated"
import Svg, { Circle } from "react-native-svg"
import { colors } from "../ui/theme.ts"

const MovingCircle = Animated.createAnimatedComponent(Circle)

const WIDTH = 4
const KNOB = 7
/** About as long as it takes until it hears again how far the video is. */
const STEP = { duration: 120, easing: Easing.linear }

/** Goes round a video as it plays or records. */
export function Ring({
  size,
  done,
  color = colors.butter,
  rest = colors.toCome,
  knob = false,
}: {
  size: number
  /** From 0 to 1. */
  done: number
  color?: string
  /** The part that is still to come. */
  rest?: string
  /** Shows that a finger can slide it. */
  knob?: boolean
}) {
  const radius = (size - (knob ? 2 * KNOB : WIDTH)) / 2
  const around = 2 * Math.PI * radius
  const part = useSharedValue(done)
  useEffect(() => {
    // Back to the start it goes at once, and not the whole way round.
    part.set(done < part.get() ? done : withTiming(Math.min(1, done), STEP))
  }, [part, done])
  const line = useAnimatedProps(() => ({ strokeDasharray: [around * part.get(), around] }))
  const place = useAnimatedProps(() => ({
    cx: size / 2 + radius * Math.cos(2 * Math.PI * part.get()),
    cy: size / 2 + radius * Math.sin(2 * Math.PI * part.get()),
  }))
  const circle = { cx: size / 2, cy: size / 2, r: radius, fill: "none", stroke: color }
  return (
    <Svg
      width={size}
      height={size}
      style={[
        StyleSheet.absoluteFill,
        { transform: [{ rotate: "-90deg" }], pointerEvents: "none" },
      ]}
    >
      <Circle {...circle} stroke={rest} strokeWidth={WIDTH} />
      <MovingCircle {...circle} strokeWidth={WIDTH} strokeLinecap="round" animatedProps={line} />
      {knob && <MovingCircle r={KNOB} fill={color} animatedProps={place} />}
    </Svg>
  )
}
