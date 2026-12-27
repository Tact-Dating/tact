import { type ReactNode, useEffect, useState } from "react"
import type { StyleProp, ViewStyle } from "react-native"
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated"
import { useReducedMotion } from "./useReducedMotion.ts"

const COMES = {
  duration: 200,
  easing: Easing.out(Easing.cubic),
  // A fade is fine for people who turned movement off, and the rest is left out below.
  reduceMotion: ReduceMotion.Never,
}

/** Something small that comes in place of something else: it fades in with a short way. */
export function Appear({
  still = false,
  after = 0,
  x = 0,
  y = 0,
  scale = 1,
  style,
  children,
}: {
  /** It was there from the beginning. */
  still?: boolean
  /** How long it stays out of sight first, in milliseconds. It has its place already. */
  after?: number
  /** From where it comes, in points. */
  x?: number
  y?: number
  /** The size it comes from. */
  scale?: number
  style?: StyleProp<ViewStyle>
  children: ReactNode
}) {
  const fades = useReducedMotion()
  const [comes] = useState(!still)
  const progress = useSharedValue(comes ? 0 : 1)
  useEffect(() => {
    if (comes) progress.set(withDelay(after, withTiming(1, COMES), ReduceMotion.Never))
  }, [comes, after, progress])
  const coming = useAnimatedStyle(() => {
    const left = fades ? 0 : 1 - progress.get()
    return {
      opacity: progress.get(),
      transform: [
        { translateX: x * left },
        { translateY: y * left },
        { scale: 1 - (1 - scale) * left },
      ],
    }
  })
  return <Animated.View style={[style, coming]}>{children}</Animated.View>
}
