import { useId } from "react"
import { StyleSheet } from "react-native"
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg"
import { colors } from "./theme.ts"

/** Over a picture, so that the white clock and battery can be read on a light one too. */
export function TopShade({ height }: { height: number }) {
  // Browsers look for it in the whole page.
  const id = useId()
  return (
    <Svg width="100%" height={height} style={styles.shade}>
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={colors.ink} stopOpacity={0.6} />
          <Stop offset="0.55" stopColor={colors.ink} stopOpacity={0.4} />
          <Stop offset="1" stopColor={colors.ink} stopOpacity={0} />
        </LinearGradient>
      </Defs>
      <Rect width="100%" height="100%" fill={`url(#${id})`} />
    </Svg>
  )
}

const styles = StyleSheet.create({
  shade: { position: "absolute", top: 0, left: 0, right: 0, pointerEvents: "none" },
})
