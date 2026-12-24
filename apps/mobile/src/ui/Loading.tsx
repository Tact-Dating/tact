import { type ReactNode, useEffect, useState } from "react"
import { type StyleProp, View, type ViewStyle } from "react-native"
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from "react-native-reanimated"
import { useTexts } from "../texts/useTexts.ts"
import { SecondButton } from "./Button.tsx"
import { Text } from "./Text.tsx"
import { colors } from "./theme.ts"
import { useReducedMotion } from "./useReducedMotion.ts"

const BREATH = { duration: 900, easing: Easing.inOut(Easing.ease) }

/** Stands where something will be, and shows that it is on its way. */
export function Breathing({
  after = 0,
  style,
  children,
}: {
  /** In milliseconds, so that several don't breathe as one. */
  after?: number
  style?: StyleProp<ViewStyle>
  children?: ReactNode
}) {
  const still = useReducedMotion()
  const light = useSharedValue(0.45)
  useEffect(() => {
    light.value = still
      ? withTiming(0.7, BREATH)
      : withDelay(after, withRepeat(withTiming(1, BREATH), -1, true))
  }, [light, still, after])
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

/** In the place of one line of text. */
export function TextBar({
  width,
  height = 14,
  after,
  onPhoto = false,
  style,
}: {
  width: number | `${number}%`
  height?: number
  after?: number
  /** On a photo or a large area of color, instead of the plain ground. */
  onPhoto?: boolean
  style?: StyleProp<ViewStyle>
}) {
  return (
    <Breathing
      {...(after !== undefined && { after })}
      style={[
        {
          width,
          maxWidth: "100%",
          height,
          borderRadius: height / 2,
          backgroundColor: onPhoto ? colors.barOnPhoto : colors.choiceLine,
        },
        style,
      ]}
    />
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
export function SlowNote({ failed = false, onAgain }: { failed?: boolean; onAgain: () => void }) {
  const texts = useTexts()
  return (
    <View accessibilityLiveRegion="polite" style={{ gap: 6 }}>
      <Text look="step">{failed ? texts.common.unreachable : texts.loading.slow}</Text>
      {!failed && <Text color={colors.soft}>{texts.loading.slowText}</Text>}
      <SecondButton label={texts.common.tryAgain} onPress={onAgain} style={{ marginTop: 14 }} />
    </View>
  )
}
