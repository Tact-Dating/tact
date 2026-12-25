import { StyleSheet } from "react-native"
import Svg, { Circle } from "react-native-svg"
import { colors } from "../ui/theme.ts"

const WIDTH = 4

/** Goes round a video as it plays or records. */
export function Ring({
  size,
  done,
  color = colors.butter,
  rest = colors.toCome,
}: {
  size: number
  /** From 0 to 1. */
  done: number
  color?: string
  /** The part that is still to come. */
  rest?: string
}) {
  const radius = (size - WIDTH) / 2
  const around = 2 * Math.PI * radius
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
      <Circle
        {...circle}
        strokeWidth={WIDTH}
        strokeLinecap="round"
        strokeDasharray={[around * Math.min(1, done), around]}
      />
    </Svg>
  )
}
