import { type ReactNode, type RefObject, useCallback, useEffect, useState } from "react"
import { Animated, Keyboard, StyleSheet, useWindowDimensions } from "react-native"
import { useBack } from "../useBack.ts"
import { FADE, SLIDE } from "./movement.ts"
import { type Standing, usePlaced } from "./Place.tsx"

interface CoverProps {
  /** What Android's back button does. */
  readonly onBack: () => void
  /** Set it to true right before a screen of the router opens, so that both move the same way. */
  readonly onward?: RefObject<boolean>
  readonly children: ReactNode
}

/**
 * A whole screen over the one that opened it, for a step that is not a screen of the router.
 * It comes in from the right and goes back there. It lies under a `Modal`, like a sheet.
 */
export function CoverScreen({ onBack, onward, children }: CoverProps) {
  const draw = useCallback(
    (standing: Standing) => (
      <SlidingScreen {...standing} onBack={onBack} {...(onward && { onward })}>
        {children}
      </SlidingScreen>
    ),
    [onBack, onward, children],
  )
  usePlaced("screen", draw)
  return null
}

function SlidingScreen({
  onBack,
  onward,
  leaving,
  covered,
  behind,
  fades,
  onGone,
  children,
}: CoverProps & Standing) {
  const { width } = useWindowDimensions()
  /** 0 is out of sight on the right, 1 is in place, and 2 is out of sight on the left. */
  const [at] = useState(() => new Animated.Value(0))
  useBack(leaving ? undefined : onBack)

  useEffect(() => Keyboard.dismiss(), [])
  useEffect(() => {
    const movement = fades ? FADE : SLIDE
    if (!leaving) {
      const coming = Animated.parallel([
        Animated.timing(at, { toValue: 1, ...movement }),
        Animated.timing(behind, { toValue: fades ? 0 : 1, ...movement }),
      ])
      coming.start()
      return () => coming.stop()
    }
    // It stays until the one above it is in place.
    if (covered) {
      const wait = setTimeout(onGone, movement.duration)
      return () => clearTimeout(wait)
    }
    const goesOn = onward?.current === true
    if (goesOn) behind.setValue(0)
    const going = Animated.parallel([
      Animated.timing(at, { toValue: goesOn ? 2 : 0, ...movement }),
      Animated.timing(behind, { toValue: 0, ...movement }),
    ])
    going.start(({ finished }) => finished && onGone())
    return () => going.stop()
  }, [leaving, covered, fades, at, behind, onward, onGone])

  const translateX = at.interpolate({
    inputRange: [0, 1, 2],
    outputRange: fades ? [0, 0, 0] : [width, 0, -width],
  })
  const opacity = at.interpolate({
    inputRange: [0, 1, 2],
    outputRange: fades ? [0, 1, 0] : [1, 1, 1],
  })
  return (
    <Animated.View
      pointerEvents={leaving ? "none" : "auto"}
      accessibilityViewIsModal={!leaving}
      style={[StyleSheet.absoluteFill, { opacity, transform: [{ translateX }] }]}
    >
      {children}
    </Animated.View>
  )
}
