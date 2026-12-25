import {
  type ComponentProps,
  type ReactNode,
  type RefObject,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
} from "react"
import { type LayoutChangeEvent, StyleSheet, View, type ViewInstance } from "react-native"
import { EDGE, TornEdge, TornSide } from "../ui/Paper.tsx"
import { useSurface } from "../ui/surface.tsx"

/** Before the words are measured, and the picture never has less than the second one. */
const LIKELY = 0.7
const LEAST = 0.5
/** So much of the picture lies under the words, because their edge is torn. */
const UNDER = 8

/** From the last word to the round buttons, their size, and the room under them. */
const BUTTONS = 18 + 62 + 24

interface Words {
  readonly ref: RefObject<ViewInstance | null>
  readonly onLayout: (event: LayoutChangeEvent) => void
}

/**
 * The words are only as high as they have to be, and the picture gets the rest. `picture`
 * is its height. Only a very long text lies over a part of it.
 */
export function useFirstPage(height: number) {
  const ref = useRef<ViewInstance>(null)
  const [taken, setTaken] = useState(Math.round(height * (1 - LIKELY)))
  // Already before it is on the screen, or the photo would jump.
  useLayoutEffect(() => {
    if (ref.current) setTaken(Math.round(ref.current.offsetHeight))
  }, [])
  const onLayout = useCallback(
    ({ nativeEvent }: LayoutChangeEvent) => setTaken(Math.round(nativeEvent.layout.height)),
    [],
  )
  const words: Words = { ref, onLayout }
  return { words, picture: Math.max(Math.round(height * LEAST), height - taken + UNDER) }
}

/** A picture, and the words on a torn paper that lies over its lower edge. */
export function FirstPage({
  page: { words, picture: height },
  picture,
  ...props
}: {
  /** From `useFirstPage`. A copy of the page has no `words`. */
  page: { readonly words?: Words | undefined; readonly picture: number }
  picture: ReactNode
} & Omit<ComponentProps<typeof WordsPaper>, "words">) {
  const { ground } = useSurface()
  return (
    <View style={{ flex: 1, backgroundColor: ground }}>
      <View style={{ height, overflow: "hidden" }}>{picture}</View>
      <WordsPaper {...props} words={words} />
    </View>
  )
}

/** Fingers go through it to the photo behind, unless there is a button on it. */
export function WordsPaper({
  words,
  buttons,
  children,
}: {
  /** From `useFirstPage`. A copy of the page has none. */
  words?: Words | undefined
  /** Leaves room for the two round ones. */
  buttons: boolean
  children: ReactNode
}) {
  const { ground } = useSurface()
  return (
    <View
      {...words}
      style={[styles.paper, { paddingBottom: buttons ? BUTTONS : 32, backgroundColor: ground }]}
    >
      <TornSide side="right" />
      <TornEdge style={{ top: 1 - EDGE, right: 5 - EDGE }} />
      {children}
    </View>
  )
}

const styles = StyleSheet.create({
  paper: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: 18,
    paddingHorizontal: 24,
    boxShadow: "0 -4px 10px rgba(10,30,27,0.24)",
    pointerEvents: "box-none",
  },
})
