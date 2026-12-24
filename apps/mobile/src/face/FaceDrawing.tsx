import Svg, { G, Path, Rect } from "react-native-svg"
import { colors } from "../ui/theme.ts"
import type { Move } from "./moves.ts"

const SHIFT: Partial<Record<Move, readonly [number, number]>> = {
  left: [-17, 0],
  right: [17, 0],
  up: [0, -15],
  down: [0, 14],
}

const HEAD =
  "M-58 -14 C-58 40 -34 76 0 76 C34 76 58 40 58 -14 M-59 -6 C-70 -14 -72 14 -56 20 M59 -6 C70 -14 72 14 56 20 M-24 70 V96 C-26 116 -96 116 -122 190 M24 70 V96 C26 116 96 116 122 190 M-58 -10 C-74 -70 -40 -104 2 -102 C44 -102 74 -66 58 -10"
const HAIR =
  "M-58 -12 C-50 -40 -28 -56 12 -62 C32 -56 50 -38 58 -12 M-48 -46 C-36 -72 -14 -86 12 -88 M-34 -50 C-22 -64 -4 -74 18 -76 M30 -80 C42 -72 50 -60 53 -46 M-20 108 C-8 116 8 116 20 108"

/** Stands in the window while the camera is off, in the thin lines of the icon. */
export function FaceDrawing({ move, sad = false }: { move?: Move | undefined; sad?: boolean }) {
  const [x, y] = (move && SHIFT[move]) ?? [0, 0]
  const nose = move === "left" ? "M2 -8 L-9 18 L2 20" : "M-2 -8 L9 18 L-2 20"
  const mouth = sad
    ? "M-14 46 C-6 41 6 41 14 46"
    : move === "smile"
      ? "M-24 36 C-12 56 12 56 24 36"
      : "M-14 42 C-6 47 6 47 14 42"
  const eyes =
    move === "blink"
      ? "M-35 -8 C-30 -4 -22 -4 -17 -8 M17 -8 C22 -4 30 -4 35 -8"
      : "M-35 -8 C-30 -15 -22 -15 -17 -8 M17 -8 C22 -15 30 -15 35 -8 M-26 -10 V-8 M26 -10 V-8"
  const line = {
    fill: "none",
    strokeWidth: 3,
    strokeLinecap: "round",
    strokeLinejoin: "round",
  } as const
  return (
    <Svg width="100%" height="100%" viewBox="-135 -183 270 366">
      <Rect x={-135} y={-183} width={270} height={366} fill={colors.deepBurgundy} />
      <G transform="translate(0 6) scale(1.12)">
        <Path d={HEAD} stroke={colors.text} {...line} />
        <Path d={HAIR} stroke={colors.gold} {...line} strokeWidth={2.2} />
        <G transform={`translate(${x} ${y})`}>
          <Path
            d="M-37 -24 C-30 -30 -22 -30 -16 -26 M37 -24 C30 -30 22 -30 16 -26"
            stroke={colors.gold}
            {...line}
            strokeWidth={2.2}
          />
          <Path d={eyes} stroke={colors.text} {...line} />
          <Path d={nose} stroke={colors.text} {...line} />
          <Path d={mouth} stroke={colors.text} {...line} />
        </G>
      </G>
    </Svg>
  )
}
