import type { ReactNode } from "react"
import { useWindowDimensions, View } from "react-native"
import Svg, { Defs, Ellipse, Path, RadialGradient, Stop } from "react-native-svg"
import { colors, litColors } from "../ui/theme.ts"
import { MOVES_IN_A_CHECK, type Move } from "./moves.ts"

/** Getting near and looking ahead are one part, and every move is one. */
export const RING = MOVES_IN_A_CHECK + 1

/** The oval that shows the camera, and the ring around it. */
const HOLE = { x: 135, y: 183 }
const LINE = { x: 144, y: 192 }
/** Room for the glow and the arrows around the ring. */
const EDGE = 34
const BOX = { x: LINE.x + EDGE, y: LINE.y + EDGE }

const RING_COLORS = { done: colors.gold, now: "#F3D9D2", open: "#4A4245" }
const LIT_RING_COLORS = { done: colors.burgundy, now: colors.slider, open: "#D6CFC8" }

const ARROWS: Partial<Record<Move, string>> = {
  left: "M-156 -14 L-168 0 L-156 14",
  right: "M156 -14 L168 0 L156 14",
  up: "M-14 -204 L0 -216 L14 -204",
  down: "M-14 204 L0 216 L14 204",
}

const pointAt = (degrees: number) => {
  const angle = ((degrees - 90) * Math.PI) / 180
  return `${(LINE.x * Math.cos(angle)).toFixed(1)} ${(LINE.y * Math.sin(angle)).toFixed(1)}`
}

/** One part of the ring, with a small gap on both sides. */
const arc = (index: number) => {
  const part = 360 / RING
  const from = pointAt(index * part + 4)
  const to = pointAt((index + 1) * part - 4)
  return `M${from} A${LINE.x} ${LINE.y} 0 0 1 ${to}`
}

/**
 * Everything around the oval. It lies on top of the camera and leaves only the oval
 * free, because phones can't reliably cut a camera picture into an oval.
 */
const AROUND = `M${-BOX.x} ${-BOX.y} H${BOX.x} V${BOX.y} H${-BOX.x} Z M0 ${-HOLE.y} A${HOLE.x} ${HOLE.y} 0 0 0 0 ${HOLE.y} A${HOLE.x} ${HOLE.y} 0 0 0 0 ${-HOLE.y} Z`

/** The oval window of the face check. On a small phone it is smaller. */
export function FaceWindow({
  children,
  oval = false,
  arrow,
  done,
  now,
  passed = false,
  lit = false,
}: {
  /** What the window shows. */
  children: ReactNode
  /** Shows how big the face should be. */
  oval?: boolean
  arrow?: Move | undefined
  /** How many parts of the ring are done. Null before the check, when it has no parts. */
  done: number | null
  /** The part that someone is at. */
  now?: number | undefined
  passed?: boolean
  /** Stands on the bright screen. */
  lit?: boolean
}) {
  const { width, height } = useWindowDimensions()
  const scale = Math.min(1, width / (BOX.x * 2 + 8), height / 844)
  const ring = lit ? LIT_RING_COLORS : RING_COLORS
  const arrowPath = arrow && ARROWS[arrow]
  return (
    <View
      style={{
        width: BOX.x * 2 * scale,
        height: BOX.y * 2 * scale,
        // The glow may reach under the words.
        marginVertical: -EDGE * scale,
        alignSelf: "center",
        alignItems: "center",
        justifyContent: "center",
        pointerEvents: "none",
      }}
    >
      <View
        style={{
          width: HOLE.x * 2 * scale,
          height: HOLE.y * 2 * scale,
          overflow: "hidden",
          backgroundColor: colors.field,
        }}
      >
        {children}
      </View>
      <Svg
        width="100%"
        height="100%"
        viewBox={`${-BOX.x} ${-BOX.y} ${BOX.x * 2} ${BOX.y * 2}`}
        style={{ position: "absolute" }}
      >
        <Defs>
          <RadialGradient id="glow" cx="50%" cy="50%" r="50%" fx="50%" fy="50%">
            <Stop offset={0.8} stopColor="#35131F" />
            <Stop offset={0.88} stopColor="#201318" />
            <Stop offset={1} stopColor={colors.ground} />
          </RadialGradient>
        </Defs>
        <Path d={AROUND} fill={lit ? litColors.ground : "url(#glow)"} fillRule="evenodd" />
        {oval && (
          <Ellipse
            cx={0}
            cy={2}
            rx={80}
            ry={104}
            fill="none"
            stroke={colors.text}
            strokeWidth={2.5}
            strokeDasharray="2 11"
            strokeLinecap="round"
          />
        )}
        {arrowPath !== undefined && (
          <Path
            d={arrowPath}
            fill="none"
            stroke={lit ? litColors.text : colors.text}
            strokeWidth={3}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
        {done === null ? (
          <Ellipse
            cx={0}
            cy={0}
            rx={LINE.x}
            ry={LINE.y}
            fill="none"
            stroke={ring.now}
            strokeWidth={3}
          />
        ) : (
          Array.from({ length: RING }, (_, index) => (
            <Path
              key={arc(index)}
              d={arc(index)}
              fill="none"
              stroke={ring[index < done ? "done" : index === now ? "now" : "open"]}
              strokeWidth={3.5}
              strokeLinecap="round"
            />
          ))
        )}
        {passed && (
          <>
            <Ellipse cx={0} cy={148} rx={28} ry={28} fill={colors.white} />
            <Path
              d="M-9 149 L-2.500 155.500 L9 142"
              fill="none"
              stroke={colors.burgundy}
              strokeWidth={3.2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        )}
      </Svg>
    </View>
  )
}
