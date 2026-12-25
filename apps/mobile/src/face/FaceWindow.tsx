import { type ReactNode, useEffect } from "react"
import { StyleSheet, useWindowDimensions, View } from "react-native"
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated"
import Svg, { Ellipse, Path } from "react-native-svg"
import { Glow, useLit } from "../ui/light.tsx"
import { colors, litColors } from "../ui/theme.ts"
import { MOVES_IN_A_CHECK, type Move } from "./moves.ts"

/** Getting near and looking ahead are one part, and every move is one. */
export const RING = MOVES_IN_A_CHECK + 1

/** The oval that shows the camera, and the ring around it. */
const HOLE = { x: 135, y: 183 }
const LINE = { x: 144, y: 192 }
/** Room for the arrows around the ring. */
const EDGE = 34
const BOX = { x: LINE.x + EDGE, y: LINE.y + EDGE }

const RING_COLORS = { done: colors.butter, now: "#BFD3CD", open: colors.toCome }
const LIT_RING_COLORS = { done: colors.pine, now: "#7FA39B", open: "#D5DDDA" }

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
  oval,
  arrow,
  done,
  now,
  passed = false,
  lit: glows = false,
  size = 1,
}: {
  /** What the window shows. */
  children: ReactNode
  /** Shows where the face should be, and how big. Without it there is never an outline. */
  oval?: boolean
  arrow?: Move | undefined
  /** How many parts of the ring are done. Null before the check, when it has no parts. */
  done: number | null
  /** The part that someone is at. */
  now?: number | undefined
  passed?: boolean
  /** Stands on the bright screen. */
  lit?: boolean
  /** Smaller, next to more words. */
  size?: number
}) {
  const { width, height } = useWindowDimensions()
  const scale = size * Math.min(1, width / (BOX.x * 2 + 8), height / 844)
  const lit = useLit(glows)
  const ring = lit ? LIT_RING_COLORS : RING_COLORS
  const arrowPath = arrow && ARROWS[arrow]
  return (
    <View
      style={{
        width: BOX.x * 2 * scale,
        height: BOX.y * 2 * scale,
        // The arrows may reach under the words.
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
          backgroundColor: colors.toCome,
        }}
      >
        {children}
      </View>
      {oval !== undefined && <Outline shown={oval} />}
      <Drawn>
        <Path d={AROUND} fill={colors.pine} fillRule="evenodd" />
      </Drawn>
      <Glow on={glows}>
        <Drawn>
          <Path d={AROUND} fill={litColors.ground} fillRule="evenodd" />
        </Drawn>
      </Glow>
      <Drawn>
        {arrowPath !== undefined && (
          <Path
            d={arrowPath}
            fill="none"
            stroke={lit ? litColors.text : colors.white}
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
            stroke={ring.done}
            strokeWidth={7}
          />
        ) : (
          Array.from({ length: RING }, (_, index) => (
            <Path
              key={arc(index)}
              d={arc(index)}
              fill="none"
              stroke={ring[index < done ? "done" : index === now ? "now" : "open"]}
              strokeWidth={7}
              strokeLinecap="round"
            />
          ))
        )}
        {passed && (
          <>
            <Ellipse cx={0} cy={148} rx={28} ry={28} fill={colors.butter} />
            <Path
              d="M-9 149 L-2.500 155.500 L9 142"
              fill="none"
              stroke={colors.ink}
              strokeWidth={3.2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        )}
      </Drawn>
    </View>
  )
}

/** One layer of the window, as large as all of it. */
const Drawn = ({ children }: { children: ReactNode }) => (
  <Svg
    width="100%"
    height="100%"
    viewBox={`${-BOX.x} ${-BOX.y} ${BOX.x * 2} ${BOX.y * 2}`}
    style={{ position: "absolute" }}
  >
    {children}
  </Svg>
)

/** The dotted oval that a face has to fill. */
function Outline({ shown }: { shown: boolean }) {
  const opacity = useSharedValue(shown ? 1 : 0)
  useEffect(() => {
    const fade = withTiming(shown ? 1 : 0, { duration: 250, reduceMotion: ReduceMotion.Never })
    // The camera loses a face for a moment now and then, which nobody has to see.
    opacity.set(shown ? withDelay(300, fade, ReduceMotion.Never) : fade)
  }, [shown, opacity])
  const style = useAnimatedStyle(() => ({ opacity: opacity.get() }))
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]}>
      <Drawn>
        <Ellipse
          cx={0}
          cy={2}
          rx={80}
          ry={104}
          fill="none"
          stroke={colors.white}
          strokeWidth={4}
          strokeDasharray="2 11"
          strokeLinecap="round"
        />
      </Drawn>
    </Animated.View>
  )
}
