import { useEffect, useState } from "react"
import { View } from "react-native"
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated"
import { useSurface } from "./surface.tsx"
import { useReducedMotion } from "./useReducedMotion.ts"

/** How long the part that moves is. */
const PART = 0.3

/** Moves along a line whose end nobody knows yet. It fills the place it stands in. */
export function LoadingLine() {
  const { text } = useSurface()
  const still = useReducedMotion()
  const [width, setWidth] = useState(0)
  const at = useSharedValue(0)
  useEffect(() => {
    at.value = 0
    if (!still) {
      at.value = withRepeat(
        withTiming(1, { duration: 1400, easing: Easing.inOut(Easing.ease) }),
        -1,
      )
    }
    return () => cancelAnimation(at)
  }, [at, still])
  const move = useAnimatedStyle(() => ({
    transform: [{ translateX: still ? 0 : width * (at.value * (1 + PART) - PART) }],
  }))
  return (
    <View
      onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
      style={{ height: "100%", overflow: "hidden" }}
    >
      <Animated.View
        style={[
          {
            width: `${PART * 100}%`,
            height: "100%",
            borderRadius: 2,
            backgroundColor: text,
          },
          move,
        ]}
      />
    </View>
  )
}
