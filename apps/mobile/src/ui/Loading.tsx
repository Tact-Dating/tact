import { type ReactNode, useEffect, useState } from "react"
import { type StyleProp, View, type ViewStyle } from "react-native"
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated"
import Svg, { Path } from "react-native-svg"
import { useAway } from "../offline/useReach.ts"
import { useTexts } from "../texts/useTexts.ts"
import { SecondButton } from "./Button.tsx"
import { SHAPES_AFTER, SHAPES_COME } from "./shapes.ts"
import { useSurface } from "./surface.tsx"
import { Text } from "./Text.tsx"
import { tornSheet } from "./torn.ts"
import { useReducedMotion } from "./useReducedMotion.ts"

const BREATH = { duration: 900, easing: Easing.inOut(Easing.ease) }
const COMES = { duration: SHAPES_COME, reduceMotion: ReduceMotion.Never }

/** How visible it is when it doesn't move. */
const REST = 0.7

/**
 * Stands where something will be, and shows that it is on its way. It comes only after a
 * moment, so that nothing flashes when that something is there at once.
 */
export function Breathing({
  after = 0,
  still: isStill = false,
  style,
  children,
}: {
  /** In milliseconds, so that several don't breathe as one. */
  after?: number
  /** Nothing is on its way any more. */
  still?: boolean
  style?: StyleProp<ViewStyle>
  children?: ReactNode
}) {
  const calm = useReducedMotion()
  const light = useSharedValue(isStill ? REST : 0)
  useEffect(() => {
    const breathing = withDelay(after, withRepeat(withTiming(1, BREATH), -1, true))
    light.value = isStill
      ? withTiming(REST, BREATH)
      : withDelay(
          SHAPES_AFTER,
          calm ? withTiming(REST, COMES) : withSequence(withTiming(0.45, COMES), breathing),
        )
  }, [light, isStill, calm, after])
  const breath = useAnimatedStyle(() => ({ opacity: light.value }))
  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      aria-hidden
      style={[style, breath]}
    >
      {children}
    </Animated.View>
  )
}

/** Any width: the paper is stretched to it. */
const STRIP = 200

/** In the place of one line of text. */
export function TextBar({
  width,
  height = 14,
  after,
  style,
}: {
  width: number | `${number}%`
  height?: number
  after?: number
  style?: StyleProp<ViewStyle>
}) {
  const { tile } = useSurface()
  return (
    <Breathing
      {...(after !== undefined && { after })}
      style={[{ width, maxWidth: "100%", height }, style]}
    >
      <Svg width="100%" height="100%" viewBox={`0 0 ${STRIP} ${height}`} preserveAspectRatio="none">
        <Path d={tornSheet(STRIP, height, height, 2.5)} fill={tile} />
      </Svg>
    </Breathing>
  )
}

/** After this, people hear that it's the connection. */
const SLOW_AFTER = 8000

/** `slow` once something takes long. `startOver` is for when someone tries again. */
export const useSlow = (waiting: boolean) => {
  const [round, setRound] = useState(0)
  const [slow, setSlow] = useState(false)
  // biome-ignore lint/correctness/useExhaustiveDependencies: each round counts from the start
  useEffect(() => {
    setSlow(false)
    if (!waiting) return
    const timer = setTimeout(() => setSlow(true), SLOW_AFTER)
    return () => clearTimeout(timer)
  }, [waiting, round])
  return { slow: waiting && slow, startOver: () => setRound(round + 1) }
}

/**
 * On or under what is still loading, or can't be loaded. While it loads, nobody has to
 * press the button.
 */
export function SlowNote({
  failed = false,
  onAgain,
  onChats,
}: {
  failed?: boolean
  onAgain: () => void
  /** Only in the feed, where new people would be. Without internet there is something else to do. */
  onChats?: (() => void) | undefined
}) {
  const { common, loading, offline } = useTexts()
  const away = useAway()
  const inFeed = onChats !== undefined
  const [title, text] =
    away === "noInternet"
      ? [offline.title, inFeed ? offline.people : offline.other]
      : away === "down"
        ? [offline.down, inFeed ? offline.downPeople : offline.downOther]
        : failed
          ? [common.unreachable, null]
          : [loading.slow, loading.slowText]
  const [label, onPress] =
    away !== "noInternet" ? [common.tryAgain, onAgain] : [offline.openChats, onChats]
  return (
    <View accessibilityLiveRegion="polite" style={{ gap: 6 }}>
      <Text look="step">{title}</Text>
      {text !== null && <Text color="soft">{text}</Text>}
      {onPress && <SecondButton label={label} onPress={onPress} style={{ marginTop: 14 }} />}
    </View>
  )
}
