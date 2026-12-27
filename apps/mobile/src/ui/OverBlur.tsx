import { Image } from "expo-image"
import { type ReactNode, useEffect } from "react"
import { StyleSheet, View } from "react-native"
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated"
import { colors } from "./theme.ts"

/**
 * A video between two layers of its blur. The upper one goes once the video is seen. The
 * lower one stays, because an iPhone says that a video is ready some time before it draws
 * it. The place this stands in has to clip it.
 */
export function OverBlur({
  blur,
  seen,
  children,
}: {
  blur: string | null
  seen: boolean
  children: ReactNode
}) {
  const light = useSharedValue(1)
  useEffect(() => {
    light.value = withTiming(seen ? 0 : 1, { duration: seen ? 280 : 0 })
  }, [light, seen])
  const fade = useAnimatedStyle(() => ({ opacity: light.value }))
  return (
    <>
      <Colors blur={blur} />
      {children}
      <Animated.View style={[StyleSheet.absoluteFill, { pointerEvents: "none" }, fade]}>
        <Colors blur={blur} />
      </Animated.View>
    </>
  )
}

const Colors = ({ blur }: { blur: string | null }) => (
  <View
    style={[StyleSheet.absoluteFill, { backgroundColor: colors.toCome, pointerEvents: "none" }]}
  >
    {blur !== null && (
      <Image
        accessible={false}
        source={{ thumbhash: blur }}
        contentFit="cover"
        style={StyleSheet.absoluteFill}
      />
    )}
  </View>
)
