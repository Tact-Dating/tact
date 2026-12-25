import { useId } from "react"
import { type StyleProp, StyleSheet, type ViewStyle } from "react-native"
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg"
import { colors } from "./theme.ts"

type Stops = ReadonlyArray<readonly [at: number, opacity: number]>

function Shade({
  height,
  color,
  stops,
  style,
}: {
  height: number
  color: string
  stops: Stops
  style: StyleProp<ViewStyle>
}) {
  // Browsers look for it in the whole page.
  const id = useId()
  return (
    <Svg width="100%" height={height} style={[styles.shade, style]}>
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          {stops.map(([at, opacity]) => (
            <Stop key={at} offset={String(at)} stopColor={color} stopOpacity={opacity} />
          ))}
        </LinearGradient>
      </Defs>
      <Rect width="100%" height="100%" fill={`url(#${id})`} />
    </Svg>
  )
}

const FOR_CLOCK: Stops = [
  [0, 0.6],
  [0.55, 0.4],
  [1, 0],
]
const INTO_PAPER: Stops = [
  [0, 0],
  [1, 1],
]

/** Over a picture, so that the white clock and battery can be read on a light one too. */
export const TopShade = ({ height }: { height: number }) => (
  <Shade height={height} color={colors.ink} stops={FOR_CLOCK} style={{ top: 0 }} />
)

/** At the lower edge of what scrolls, so that it is clear that more comes. */
export const MoreBelow = ({ color }: { color: string }) => (
  <Shade height={28} color={color} stops={INTO_PAPER} style={{ bottom: 0 }} />
)

const styles = StyleSheet.create({
  shade: { position: "absolute", left: 0, right: 0, pointerEvents: "none" },
})
