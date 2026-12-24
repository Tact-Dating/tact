import { type ReactNode, useEffect, useState } from "react"
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated"

const COMES = {
  duration: 240,
  easing: Easing.out(Easing.cubic),
  // A fade is fine for people who turned movement off, and the rest is left out below.
  reduceMotion: ReduceMotion.Never,
}

/** More than any message is high. Takes all its room away until its height is known. */
const NO_ROOM = 100_000

/**
 * One row of a chat. A new one comes up from the text field and pushes the others up
 * with it. Its margin does that, so at the end nothing of it stays behind and the
 * row can still grow.
 */
export function Arriving({
  isNew,
  fades,
  children,
}: {
  isNew: boolean
  /** Without movement. */
  fades: boolean
  children: ReactNode
}) {
  // It is new only when it comes, not when it is drawn again.
  const [comes] = useState(isNew)
  const height = useSharedValue(NO_ROOM)
  const progress = useSharedValue(comes ? 0 : 1)
  useEffect(() => {
    if (comes && fades) progress.set(withTiming(1, COMES))
  }, [comes, fades, progress])
  const coming = useAnimatedStyle(() => ({
    opacity: progress.get(),
    marginBottom: fades || progress.get() === 1 ? 0 : -height.get() * (1 - progress.get()),
  }))
  return (
    <Animated.View
      onLayout={({ nativeEvent }) => {
        if (!comes || fades || height.get() !== NO_ROOM) return
        height.set(nativeEvent.layout.height)
        progress.set(withTiming(1, COMES))
      }}
      // The room between two messages belongs to the row, so that it comes with it.
      style={[{ paddingTop: 10 }, coming]}
    >
      {children}
    </Animated.View>
  )
}
