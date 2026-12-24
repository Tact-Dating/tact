import { useEffect, useState } from "react"
import { StyleSheet, View } from "react-native"
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedProps,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated"
import Svg, { Rect } from "react-native-svg"
import { useSurface } from "./surface.tsx"
import { useReducedMotion } from "./useReducedMotion.ts"

const MovingRect = Animated.createAnimatedComponent(Rect)

/** How long the line that runs is, as a part of the way round. */
const RUNNER = 0.22
const ROUND = { duration: 1700, easing: Easing.linear }
const FILL = { duration: 350, easing: Easing.out(Easing.quad) }

/**
 * A line on the edge of a picture or a button, which has to clip nothing. With `done`
 * it fills up from the top left. Without, it runs round for as long as nobody knows
 * how far it is.
 */
export function EdgeLine({
  radius,
  done,
  thickness = 3,
  color,
}: {
  radius: number
  /** From 0 to 1. */
  done?: number | undefined
  thickness?: number
  color?: string
}) {
  const { text } = useSurface()
  const still = useReducedMotion()
  const [{ width, height }, setSize] = useState({ width: 0, height: 0 })
  const runs = done === undefined
  const part = useSharedValue(runs ? 0 : done)
  useEffect(() => {
    if (runs) {
      part.value = 0
      if (!still) part.value = withRepeat(withTiming(1, ROUND), -1)
    } else part.value = withTiming(done, FILL)
    return () => cancelAnimation(part)
  }, [part, runs, done, still])

  const [w, h] = [Math.max(0, width - thickness), Math.max(0, height - thickness)]
  const corner = Math.max(0, Math.min(radius - thickness / 2, w / 2, h / 2))
  const around = 2 * (w + h) - (8 - 2 * Math.PI) * corner
  const move = useAnimatedProps(() =>
    runs
      ? {
          strokeDasharray: [around * RUNNER, around * (1 - RUNNER)],
          strokeDashoffset: -around * part.value,
        }
      : {
          strokeDasharray: [around * part.value, around * 2],
          strokeDashoffset: 0,
        },
  )
  const shape = {
    ...{ x: thickness / 2, y: thickness / 2, width: w, height: h, rx: corner, ry: corner },
    ...{ fill: "none", stroke: color ?? text, strokeWidth: thickness },
  }
  return (
    <View
      style={[StyleSheet.absoluteFill, { pointerEvents: "none" }]}
      onLayout={({ nativeEvent: { layout } }) =>
        setSize({ width: layout.width, height: layout.height })
      }
    >
      {width > 0 && (
        <Svg width={width} height={height}>
          {!runs && <Rect {...shape} strokeOpacity={0.25} />}
          <MovingRect {...shape} strokeLinecap="round" animatedProps={move} />
        </Svg>
      )}
    </View>
  )
}
