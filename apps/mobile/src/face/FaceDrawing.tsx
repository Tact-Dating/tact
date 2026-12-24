import { StyleSheet, View } from "react-native"
import Svg, { G, Path } from "react-native-svg"
import { Scene } from "../ui/Scene.tsx"
import { colors } from "../ui/theme.ts"
import type { Move } from "./moves.ts"

const SHIFT: Partial<Record<Move, readonly [number, number]>> = {
  left: [-19, 0],
  right: [19, 0],
  up: [0, -17],
  down: [0, 16],
}

const HAIR = "M-72 30 C-86 -60 -52 -112 4 -110 C58 -108 86 -58 72 30 C64 60 -64 60 -72 30 Z"
const HEAD =
  "M-56 -20 C-56 -66 -30 -84 0 -84 C30 -84 56 -66 56 -20 C56 36 32 74 0 74 C-32 74 -56 36 -56 -20 Z"
const NECK = "M-24 56 H24 V108 C24 128 -24 128 -24 108 Z"
const BODY = "M-134 230 C-128 130 -66 106 -25 100 C-14 116 14 116 25 100 C66 106 128 130 134 230 Z"
const FRINGE =
  "M-58 -26 C-60 -78 -28 -96 2 -94 C38 -94 60 -72 58 -26 C40 -34 18 -46 8 -62 C-6 -44 -34 -30 -58 -26 Z"

const line = {
  fill: "none",
  stroke: colors.ink,
  strokeWidth: 4,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const

/** Stands in the window while the camera is off: someone who does what is asked. */
export function FaceDrawing({ move, sad = false }: { move?: Move | undefined; sad?: boolean }) {
  const [x, y] = (move && SHIFT[move]) ?? [0, 0]
  const nose = move === "left" ? "M2 -8 L-8 16 L2 18" : "M-2 -8 L8 16 L-2 18"
  const mouth = sad
    ? "M-15 46 C-6 39 6 39 15 46"
    : move === "smile"
      ? "M-24 36 C-12 56 12 56 24 36"
      : "M-15 40 C-6 47 6 47 15 40"
  return (
    <View style={StyleSheet.absoluteFill}>
      <Scene name="river" />
      <Svg width="100%" height="100%" viewBox="-135 -183 270 366" style={StyleSheet.absoluteFill}>
        <G transform="translate(0 12) scale(1.12)">
          <Path d={HAIR} fill="#5B2A20" />
          <Path d={NECK} fill="#D99A76" />
          <Path d={BODY} fill={colors.brick} stroke={colors.paper} strokeWidth={2.5} />
          <Path d={HEAD} fill="#F0BE9B" />
          <Path d={FRINGE} fill="#5B2A20" />
          <G transform={`translate(${x} ${y})`}>
            <Path d="M-37 -26 C-30 -32 -22 -32 -16 -28 M37 -26 C30 -32 22 -32 16 -28" {...line} />
            {move === "blink" ? (
              <Path d="M-35 -8 C-30 -3 -22 -3 -17 -8 M17 -8 C22 -3 30 -3 35 -8" {...line} />
            ) : (
              <Path d="M-26 -12 V-6 M26 -12 V-6" {...line} strokeWidth={9} />
            )}
            <Path d={nose} {...line} strokeWidth={3} stroke="#B9724F" />
            <Path d={mouth} {...line} stroke={colors.brick} />
          </G>
        </G>
      </Svg>
    </View>
  )
}
