import type { Caption } from "@tact/api"
import { useEffect } from "react"
import { View } from "react-native"
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated"
import { Paper } from "../ui/Paper.tsx"
import { Text } from "../ui/Text.tsx"
import { useReducedMotion } from "../ui/useReducedMotion.ts"
import { captionAt, isBetweenCaptions } from "./captions.ts"

const easing = Easing.out(Easing.cubic)
// A fade is fine for people who turned movement off. The way is left out below.
const reduceMotion = ReduceMotion.Never
const COMES = { duration: 260, easing, reduceMotion }
/** The old words are nearly gone when the new ones come, so nobody sees both. */
const WORDS_GO = { duration: 90, reduceMotion }
const WORDS_COME = { duration: 130, reduceMotion }

/** How far the paper comes up, in points. */
const WAY = 14

/**
 * The paper on a video with what someone says. It comes with the first words, leaves
 * after the last ones, and in between only the words change. All of them are there
 * from the beginning, one over the other, so the paper has room for the longest and
 * never changes its size. Without captions it is there all the time.
 */
export function CaptionPaper({
  title,
  captions,
  seconds,
}: {
  title: string
  captions: ReadonlyArray<Caption>
  /** Where the video is. */
  seconds: number
}) {
  const fades = useReducedMotion()
  const isThere = captions.length === 0 || isBetweenCaptions(captions, seconds)
  const there = useSharedValue(isThere ? 1 : 0)
  useEffect(() => {
    there.set(withTiming(isThere ? 1 : 0, COMES))
  }, [isThere, there])
  const coming = useAnimatedStyle(() => ({
    opacity: there.get(),
    transform: [{ translateY: fades ? 0 : (1 - there.get()) * WAY }],
  }))
  const now = captionAt(captions, seconds)

  return (
    <Animated.View style={coming}>
      <Paper
        surface="paper"
        seed={19}
        tilt={-0.5}
        style={{ paddingVertical: 12, paddingHorizontal: 18 }}
      >
        <Text look="label" style={{ fontSize: 14, lineHeight: 19 }}>
          {title}
        </Text>
        {/* Screen readers skip them, because they come and go too fast. */}
        <View
          aria-hidden
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{ flexDirection: "row", alignItems: "flex-start" }}
        >
          {captions.map((caption, at) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: lines stay where they are
            <Words key={at} text={caption.text} shown={caption === now} />
          ))}
        </View>
      </Paper>
    </Animated.View>
  )
}

function Words({ text, shown }: { text: string; shown: boolean }) {
  const there = useSharedValue(shown ? 1 : 0)
  useEffect(() => {
    there.set(
      shown
        ? withDelay(WORDS_GO.duration, withTiming(1, WORDS_COME), reduceMotion)
        : withTiming(0, WORDS_GO),
    )
  }, [shown, there])
  const fade = useAnimatedStyle(() => ({ opacity: there.get() }))
  return (
    // As wide as the row, and the next one begins at the same place.
    <Animated.View style={[{ width: "100%", flexShrink: 0, marginRight: "-100%" }, fade]}>
      <Text look="lead">{text}</Text>
    </Animated.View>
  )
}
