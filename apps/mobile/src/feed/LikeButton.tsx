import { useEffect, useRef } from "react"
import { Pressable, StyleSheet, View } from "react-native"
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated"
import { useTexts } from "../texts/useTexts.ts"
import { Heart } from "../ui/icons.tsx"
import { colors } from "../ui/theme.ts"

/** In milliseconds. The feed waits this long, so that people see their heart before it moves on. */
export const LIKE_TAKES = 700

const SIZE = 62

/**
 * The heart. Once it is tapped, it beats and the button turns dark. A second one
 * flies up, because the finger still covers the button. With less motion turned on in
 * the phone's settings, only the color changes.
 */
export function LikeButton({ liked, onPress }: { liked: boolean; onPress: () => void }) {
  const texts = useTexts()
  const filled = useSharedValue(liked ? 1 : 0)
  const beat = useSharedValue(1)
  const flight = useSharedValue(1)
  const before = useRef(liked)
  useEffect(() => {
    if (before.current === liked) return
    before.current = liked
    filled.set(withTiming(liked ? 1 : 0, { duration: 260, easing: Easing.out(Easing.cubic) }))
    if (!liked) return
    beat.set(
      withSequence(
        withTiming(0.7, { duration: 90 }),
        withSpring(1, { mass: 0.6, stiffness: 380, damping: 9 }),
      ),
    )
    flight.set(0)
    flight.set(withTiming(1, { duration: LIKE_TAKES, easing: Easing.out(Easing.quad) }))
  }, [liked, filled, beat, flight])

  const beating = useAnimatedStyle(() => ({ transform: [{ scale: beat.get() }] }))
  const spreading = useAnimatedStyle(() => ({ transform: [{ scale: filled.get() }] }))
  const lighter = useAnimatedStyle(() => ({ opacity: filled.get() }))
  const ring = useAnimatedStyle(() => ({
    opacity: interpolate(flight.get(), [0, 0.7, 1], [0.8, 0, 0]),
    transform: [{ scale: interpolate(flight.get(), [0, 0.7, 1], [1, 1.8, 1.8]) }],
  }))
  const flying = useAnimatedStyle(() => ({
    opacity: interpolate(flight.get(), [0, 0.1, 0.6, 1], [0, 1, 1, 0]),
    transform: [
      { translateY: -130 * flight.get() },
      { rotate: `${interpolate(flight.get(), [0, 0.5, 1], [0, -12, 4])}deg` },
      { scale: interpolate(flight.get(), [0, 0.5, 1], [0.8, 1.7, 1.9]) },
    ],
  }))

  return (
    <View style={styles.place}>
      <Animated.View style={[styles.over, styles.ring, ring]} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={liked ? texts.feed.liked : texts.feed.like}
        accessibilityState={{ disabled: liked }}
        disabled={liked}
        onPress={onPress}
        style={({ pressed }) => ({ flex: 1, transform: [{ scale: pressed ? 0.92 : 1 }] })}
      >
        <Animated.View style={[styles.button, beating]}>
          <Animated.View style={[styles.over, styles.fill, spreading]} />
          <Heart color={colors.ink} />
          <Animated.View style={[styles.over, lighter]}>
            <Heart color={colors.butter} />
          </Animated.View>
        </Animated.View>
      </Pressable>
      <Animated.View style={[styles.over, flying]}>
        <Heart color={colors.butter} />
      </Animated.View>
    </View>
  )
}

const styles = StyleSheet.create({
  place: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    boxShadow: "0 4px 10px rgba(10,30,27,0.35)",
  },
  over: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    pointerEvents: "none",
  },
  button: {
    flex: 1,
    borderRadius: SIZE / 2,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.butter,
  },
  // A little larger, or a yellow line would stay at the edge.
  fill: {
    inset: -1,
    borderRadius: SIZE / 2,
    // The dark circle alone can't be seen on dark paper, and the rim alone not on light photos.
    borderWidth: 4,
    borderColor: colors.paper,
    backgroundColor: colors.ink,
  },
  ring: { borderRadius: SIZE / 2, borderWidth: 2, borderColor: colors.butter },
})
