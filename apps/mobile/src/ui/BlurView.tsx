import { Image } from "expo-image"
import { useEffect } from "react"
import { StyleSheet } from "react-native"
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated"
import { colors } from "./theme.ts"

/** Lies over a video until its first picture is there. */
export function BlurView({ blur, gone }: { blur: string | null; gone: boolean }) {
  const light = useSharedValue(1)
  useEffect(() => {
    light.value = withTiming(gone ? 0 : 1, { duration: gone ? 280 : 0 })
  }, [light, gone])
  const fade = useAnimatedStyle(() => ({ opacity: light.value }))
  return (
    <Animated.View
      style={[
        StyleSheet.absoluteFill,
        { backgroundColor: colors.deepBurgundy, pointerEvents: "none" },
        fade,
      ]}
    >
      {blur !== null && (
        <Image
          accessible={false}
          source={{ thumbhash: blur }}
          contentFit="cover"
          style={StyleSheet.absoluteFill}
        />
      )}
    </Animated.View>
  )
}
