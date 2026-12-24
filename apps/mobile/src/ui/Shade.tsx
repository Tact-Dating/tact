import { useId } from "react"
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg"
import { colors } from "./theme.ts"

/** Darkens the edge of a photo, so that words on it can be read. */
export function Shade({ edge, height }: { edge: "top" | "bottom"; height: number }) {
  const id = useId()
  const most = edge === "top" ? 0.5 : 1
  const [from, to] = edge === "top" ? ["0", "1"] : ["1", "0"]
  return (
    <Svg
      width="100%"
      height={height}
      style={{ position: "absolute", left: 0, right: 0, [edge]: 0, pointerEvents: "none" }}
    >
      <Defs>
        <LinearGradient id={id} x1="0" y1={from} x2="0" y2={to}>
          <Stop offset={0} stopColor={colors.ground} stopOpacity={most} />
          <Stop offset={0.34} stopColor={colors.ground} stopOpacity={most * 0.78} />
          <Stop offset={1} stopColor={colors.ground} stopOpacity={0} />
        </LinearGradient>
      </Defs>
      <Rect width="100%" height="100%" fill={`url(#${id})`} />
    </Svg>
  )
}
