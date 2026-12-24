import type { Photo } from "@tact/api"
import { useEffect } from "react"
import { View } from "react-native"
import Animated, {
  cancelAnimation,
  Easing,
  interpolate,
  useAnimatedProps,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated"
import Svg, { Path } from "react-native-svg"
import { PhotoView } from "./PhotoView.tsx"
import { colors } from "./theme.ts"
import { useReducedMotion } from "./useReducedMotion.ts"

const HEAD =
  "M112 92 C108 112 106 122 104 130 C100 140 92 148 88 158 C88 164 94 165 98 166 C97 170 92 174 93 178 C95 181 99 181 101 182 C98 185 95 188 97 192 C99 195 102 196 102 200 C98 214 108 224 126 222 C140 220 152 214 160 206 M150 214 C152 236 150 256 136 270 C112 286 74 292 52 330 M206 210 C208 244 216 262 242 276 C266 288 280 306 286 330 M112 92 C118 62 146 44 178 46 C214 46 242 72 242 110 C244 136 236 158 226 176 C220 190 214 200 206 210 M196 48 C200 28 226 18 244 30 C262 42 262 68 238 80"
const DETAILS =
  "M113 90 C134 100 166 92 196 50 M116 102 C146 116 186 100 212 58 M124 112 C150 126 200 118 224 76 M190 118 C208 116 226 108 236 92 M198 150 C212 146 228 138 236 122 M202 172 C212 168 222 162 228 154 M176 134 C188 126 200 136 196 150 C194 162 184 170 178 164 M182 140 C188 138 190 146 186 152 M114 136 C120 132 126 132 130 135 M112 146 C118 143 124 145 126 149 M132 70 C146 58 166 54 184 58 M214 28 C226 26 238 34 240 46 M212 40 C222 38 230 44 230 54 M176 176 C178 180 178 184 176 188 M88 316 C96 306 108 300 120 298 M206 236 C196 250 180 258 160 262"

/** The longest of the lines in each, so that a dash can cover all of it. */
const LONGEST = { head: 300, details: 118 }

const LINE = { fill: "none", strokeLinecap: "round", strokeLinejoin: "round" } as const

/** About the same on the screen, whatever the size. */
const thickness = (width: number) => (width > 200 ? 2.4 : 5)

/** The line drawing alone, for a place that has its own background. */
export function PortraitLines({ width }: { width: number }) {
  const thick = thickness(width)
  return (
    <Svg width={width} height={width * 1.28} viewBox="40 10 250 320">
      <Path d={DETAILS} stroke={colors.gold} strokeWidth={thick * 0.7} {...LINE} />
      <Path d={HEAD} stroke={colors.text} strokeWidth={thick} {...LINE} />
    </Svg>
  )
}

const MovingPath = Animated.createAnimatedComponent(Path)

const DRAW = { duration: 2100, easing: Easing.inOut(Easing.ease) }
const ERASE = { duration: 900, easing: Easing.in(Easing.ease) }

/** The same drawing while we don't know yet who it is. It draws itself, again and again. */
export function DrawnPortrait({ width, after = 0 }: { width: number; after?: number }) {
  const still = useReducedMotion()
  const drawn = useSharedValue(0)
  useEffect(() => {
    drawn.value = still
      ? 1
      : withDelay(
          after,
          withRepeat(withSequence(withTiming(1, DRAW), withDelay(1200, withTiming(0, ERASE))), -1),
        )
    return () => cancelAnimation(drawn)
  }, [drawn, still, after])
  // A dash starts over in every line of a path, so all of them grow at once.
  const head = useAnimatedProps(() => ({
    strokeDashoffset: LONGEST.head * (1 - Math.min(1, drawn.value / 0.8)),
  }))
  const details = useAnimatedProps(() => ({
    strokeDashoffset: LONGEST.details * (1 - interpolate(drawn.value, [0.35, 1], [0, 1], "clamp")),
  }))
  const thick = thickness(width)
  return (
    <Svg width={width} height={width * 1.28} viewBox="40 10 250 320">
      <MovingPath
        d={DETAILS}
        stroke={colors.gold}
        strokeWidth={thick * 0.7}
        strokeDasharray={[LONGEST.details, LONGEST.details * 2]}
        animatedProps={details}
        {...LINE}
      />
      <MovingPath
        d={HEAD}
        stroke={colors.text}
        strokeWidth={thick}
        strokeDasharray={[LONGEST.head, LONGEST.head * 2]}
        animatedProps={head}
        {...LINE}
      />
    </Svg>
  )
}

/** Someone's photo in a circle, or a drawing when we don't have one or they don't show it. */
export function Portrait({
  size,
  photo,
  loading = false,
  after,
}: {
  size: number
  photo?: Photo | null | undefined
  /** We don't know yet whether there is a photo. */
  loading?: boolean
  after?: number
}) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        overflow: "hidden",
        alignItems: "center",
        backgroundColor: colors.deepBurgundy,
      }}
    >
      {photo ? (
        <PhotoView photo={photo} hidden={photo.state === "blurred"} blurring={12} />
      ) : loading ? (
        <DrawnPortrait width={size * 0.86} {...(after !== undefined && { after })} />
      ) : (
        <PortraitLines width={size * 0.86} />
      )}
    </View>
  )
}
