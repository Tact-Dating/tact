import { type ReactNode, useState } from "react"
import { type StyleProp, StyleSheet, useWindowDimensions, View, type ViewStyle } from "react-native"
import Svg, { Path } from "react-native-svg"
import { On, useSurface } from "./surface.tsx"
import { colors, type SurfaceName, surfaces } from "./theme.ts"
import { hill, tornEdge, tornSheet } from "./torn.ts"

const SHADOW = "0 4px 9px rgba(10,30,27,0.24)"

/** How far the light edge of the paper stands out. */
const FIBER = 2

/**
 * A piece of torn paper. It is there at once as a plain one, and gets its edge as soon as
 * its size is known.
 */
export function Paper({
  surface,
  seed = 1,
  tilt = 0,
  edge = surface === "paper" ? colors.white : colors.paper,
  style,
  children,
}: {
  surface: SurfaceName
  /** Two that are next to each other need different ones, or they look like copies. */
  seed?: number
  /** In degrees. */
  tilt?: number
  /** The color of the light edge. On light paper it has to be white, or nobody sees it. */
  edge?: string
  /** For the place and the size. The space inside belongs into it too. */
  style?: StyleProp<ViewStyle>
  children?: ReactNode
}) {
  const [{ width, height }, setSize] = useState({ width: 0, height: 0 })
  const { ground } = surfaces[surface]
  return (
    <View
      onLayout={({ nativeEvent: { layout } }) =>
        setSize({ width: layout.width, height: layout.height })
      }
      style={[style, tilt !== 0 && { transform: [{ rotate: `${tilt}deg` }] }]}
    >
      <View style={[styles.plain, { backgroundColor: ground }]} />
      {width > 0 && (
        <Svg
          width={width + 2 * FIBER}
          height={height + 2 * FIBER}
          viewBox={`${-FIBER} ${-FIBER} ${width + 2 * FIBER} ${height + 2 * FIBER}`}
          style={styles.edge}
        >
          <Path
            transform={`translate(${-FIBER} ${-FIBER})`}
            d={tornSheet(width + 2 * FIBER, height + 2 * FIBER, seed)}
            fill={edge}
          />
          <Path d={tornSheet(width, height, seed + 100)} fill={ground} />
        </Svg>
      )}
      <On surface={surface}>{children}</On>
    </View>
  )
}

/** A photo with a torn paper edge around it. It fills the size that `style` gives it. */
export function Frame({
  seed,
  tilt = 0,
  border = 7,
  style,
  children,
}: {
  seed?: number
  tilt?: number
  /** How wide the paper is around the picture. */
  border?: number
  style?: StyleProp<ViewStyle>
  children?: ReactNode
}) {
  return (
    <Paper
      surface="paper"
      tilt={tilt}
      {...(seed !== undefined && { seed })}
      style={[{ padding: border }, style]}
    >
      <View style={{ flex: 1, overflow: "hidden" }}>{children}</View>
    </Paper>
  )
}

/** How high the torn edge of a large sheet is. */
export const EDGE = 12
/** So much of it is sometimes torn away. */
const DEPTH = 6
/** The light edge ends behind the paper, or a thin line of it shows where both end. */
const BEHIND = EDGE - 2

/**
 * The torn upper edge of a paper that goes on below, over the whole width. It stands with
 * its last points on that paper, so give it to a parent that doesn't clip.
 */
export function TornEdge({
  color,
  seed = 3,
  fiber = true,
  style,
}: {
  /** The one of this surface, unless it is given. */
  color?: string
  seed?: number
  /** Shows the light inside of the paper along the edge. */
  fiber?: boolean
  style?: StyleProp<ViewStyle>
}) {
  const { ground } = useSurface()
  const window = useWindowDimensions()
  const [width, setWidth] = useState(window.width)
  return (
    <View
      onLayout={({ nativeEvent }) => setWidth(Math.ceil(nativeEvent.layout.width))}
      style={[styles.torn, style]}
    >
      <Svg width={width} height={EDGE}>
        {fiber && <Path d={tornEdge(width, BEHIND, seed + 40, DEPTH - 1)} fill={colors.paper} />}
        <Path d={tornEdge(width, EDGE, seed, DEPTH, fiber ? 3 : 0)} fill={color ?? ground} />
      </Svg>
    </View>
  )
}

/** The torn side of a paper. It stands out over it by `EDGE`, so the parent must not clip. */
export function TornSide({ side, seed = 5 }: { side: "left" | "right"; seed?: number }) {
  const { ground } = useSurface()
  const window = useWindowDimensions()
  const [length, setLength] = useState(window.height)
  // It is an upper edge, turned.
  const turn = side === "left" ? "matrix(0 1 1 0 0 0)" : `matrix(0 1 -1 0 ${EDGE} 0)`
  return (
    <View
      onLayout={({ nativeEvent }) => setLength(Math.ceil(nativeEvent.layout.height))}
      style={[styles.side, side === "left" ? { left: 1 - EDGE } : { right: 1 - EDGE }]}
    >
      <Svg width={EDGE} height={length}>
        <Path
          transform={turn}
          d={tornEdge(length, BEHIND, seed + 40, DEPTH - 1)}
          fill={colors.paper}
        />
        <Path transform={turn} d={tornEdge(length, EDGE, seed, DEPTH, 3)} fill={ground} />
      </Svg>
    </View>
  )
}

const HILLS = 190

/** Lies at the bottom of a dark screen, behind everything. */
export function Hills() {
  const { hills } = useSurface()
  const { width } = useWindowDimensions()
  if (hills === null) return null
  return (
    <Svg width={width} height={HILLS} style={styles.hills}>
      <Path d={hill(width, HILLS, 55, 16, 0)} fill={hills[0]} />
      <Path d={hill(width, HILLS, 117, -10, 60)} fill={hills[1]} />
    </Svg>
  )
}

const styles = StyleSheet.create({
  plain: { position: "absolute", inset: 3, boxShadow: SHADOW },
  edge: { position: "absolute", top: -FIBER, left: -FIBER, pointerEvents: "none" },
  torn: { position: "absolute", left: 0, right: 0, height: EDGE, pointerEvents: "none" },
  side: { position: "absolute", top: 0, bottom: 0, width: EDGE, pointerEvents: "none" },
  hills: { position: "absolute", bottom: 0, left: 0, pointerEvents: "none" },
})
