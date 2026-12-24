import Svg, { Ellipse, G, Path, Rect } from "react-native-svg"
import { colors } from "../ui/theme.ts"
import type { Move } from "./moves.ts"

const SHIFT: Partial<Record<Move, readonly [number, number]>> = {
  left: [-17, 0],
  right: [17, 0],
  up: [0, -15],
  down: [0, 14],
}

/** Stands in the round window while the camera is off. */
export function FaceDrawing({ move, sad = false }: { move?: Move | undefined; sad?: boolean }) {
  const [x, y] = (move && SHIFT[move]) ?? [0, 0]
  const nose = move === "left" ? "M2 -14 L-10 14 L2 16" : "M-2 -14 L10 14 L-2 16"
  const mouth = sad
    ? "M-14 40 L14 40"
    : move === "smile"
      ? "M-26 30 Q0 62 26 30"
      : "M-14 36 Q0 46 14 36"
  const eyes =
    move === "blink" ? "M-32 -20 L-18 -20 M18 -20 L32 -20" : "M-25 -24 L-25 -16 M25 -24 L25 -16"
  return (
    <Svg width="100%" height="100%" viewBox="-136 -136 272 272">
      <Path d="M-122 260 C-122 116 -72 74 0 74 C72 74 122 116 122 260 Z" fill={colors.lilac} />
      <Rect x={-24} y={42} width={48} height={50} fill="#D9A47E" />
      <Ellipse cx={0} cy={-8} rx={58} ry={72} fill="#EDBE99" />
      <Path
        d="M-60 -14 Q-62 -88 0 -88 Q62 -88 60 -14 Q46 -48 0 -50 Q-46 -48 -60 -14 Z"
        fill={colors.ink}
      />
      <G
        transform={`translate(${x} ${y})`}
        stroke={colors.ink}
        strokeWidth={5}
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <Path d={eyes} />
        <Path d={nose} strokeWidth={4} />
        <Path d={mouth} />
      </G>
    </Svg>
  )
}
