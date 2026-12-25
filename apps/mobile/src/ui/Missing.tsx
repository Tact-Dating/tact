import {
  createContext,
  type ReactNode,
  type RefObject,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react"
import {
  AccessibilityInfo,
  Platform,
  type StyleProp,
  type TextStyle,
  View,
  type ViewInstance,
  type ViewStyle,
} from "react-native"
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from "react-native-reanimated"
import { Text } from "./Text.tsx"

/** A screen that scrolls brings this part into view. */
export const ShowPart = createContext<(part: RefObject<ViewInstance | null>) => void>(
  () => undefined,
)

/** What has to be said about one part of a screen. */
export interface Gap {
  /** Null until someone tries to go on without it, and again when it is there. */
  readonly text: string | null
  /** How often someone tried. */
  readonly tries: number
  /** The one to look at, when there are several. */
  readonly first: boolean
}

/**
 * For a button that people can always press. It gets what is missing in each part, or
 * null. `isReady` is for the press: when something is missing, it answers no, and the
 * parts say so through `Missing`.
 */
export function useMissing<Part extends string>(parts: Record<Part, string | null>) {
  const [tried, setTried] = useState({ tries: 0, parts: null as typeof parts | null })
  const missing = (Object.keys(parts) as Part[]).filter((part) => parts[part] !== null)
  const isReady = () => {
    if (missing.length === 0) return true
    setTried(({ tries }) => ({ tries: tries + 1, parts }))
    // Browsers read it out themselves, because it is an alert.
    if (Platform.OS !== "web") {
      const words = missing.map((part) => parts[part]).join(" ")
      AccessibilityInfo.announceForAccessibilityWithOptions(words, { queue: true })
    }
    return false
  }
  const gapOf = (part: Part): Gap => ({
    // When something else is missing by now, it waits for the next try.
    text: tried.parts?.[part] === parts[part] ? parts[part] : null,
    tries: tried.tries,
    first: missing[0] === part,
  })
  return { isReady, gapOf }
}

/** Says right under the children what is missing in them, and they move a little. */
export function Missing({
  gap,
  still = false,
  otherwise,
  style,
  textStyle,
  children,
}: {
  gap: Gap
  /** The children don't move. Use `Shake` around what should. */
  still?: boolean
  /** Stands there while nothing has to be said. */
  otherwise?: ReactNode
  style?: StyleProp<ViewStyle>
  textStyle?: StyleProp<TextStyle>
  children?: ReactNode
}) {
  const { text, tries, first } = gap
  const part = useRef<ViewInstance>(null)
  const show = useContext(ShowPart)
  const isMissing = text !== null && first
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when someone tries, not when the text changes
  useEffect(() => {
    if (tries > 0 && isMissing) show(part)
  }, [tries])
  return (
    <View ref={part} collapsable={false} style={[{ gap: 12 }, style]}>
      {still ? children : <Shake gap={gap}>{children}</Shake>}
      {text === null ? (
        otherwise
      ) : (
        // A new one each time, so that browsers read it out again.
        <Text key={tries} look="label" color="danger" accessibilityRole="alert" style={textStyle}>
          {text}
        </Text>
      )}
    </View>
  )
}

const step = (x: number) => withTiming(x, { duration: 65, reduceMotion: ReduceMotion.System })

/** Moves a little to both sides each time someone tries to go on without it. */
export function Shake({
  gap: { text, tries },
  style,
  children,
}: {
  gap: Gap
  style?: StyleProp<ViewStyle>
  children: ReactNode
}) {
  const x = useSharedValue(0)
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when someone tries, not when the text changes
  useEffect(() => {
    if (tries > 0 && text !== null)
      x.set(withSequence(step(-6), step(6), step(-4), step(3), step(0)))
  }, [tries])
  const moving = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }))
  return <Animated.View style={[style, moving]}>{children}</Animated.View>
}
