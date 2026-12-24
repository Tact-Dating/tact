import { type ReactNode, useEffect, useLayoutEffect, useState } from "react"
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Keyboard,
  Platform,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native"

const SLIDE = { duration: 420, easing: Easing.bezier(0.32, 0.72, 0, 1), useNativeDriver: true }
const FADE = { duration: 200, easing: Easing.linear, useNativeDriver: true }

/** How far the lower screen moves, as a part of the width. */
const UNDER = 0.3

type Scene<At> = { readonly at: At; readonly children: ReactNode }
type Shown<At> = Scene<At> & {
  /** The screen before this one, until it is out of sight. */
  readonly leaving: Scene<At> | null
  readonly progress: Animated.Value
}

/**
 * Movement between screens that are not screens of the router, the same way the
 * router's own move. Later ones in `order` come in from the right, on top.
 *
 * The screen that leaves stays as it was last drawn, so a sheet that is open
 * belongs next to this, not inside.
 */
export function Slides<At extends string>({
  order,
  at,
  children,
}: {
  order: ReadonlyArray<At>
  at: At
  children: ReactNode
}) {
  const { width } = useWindowDimensions()
  const fades = useReducedMotion()
  const [shown, setShown] = useState<Shown<At>>(() => ({
    at,
    children,
    leaving: null,
    progress: new Animated.Value(1),
  }))
  if (shown.at !== at) {
    const leaving = { at: shown.at, children: shown.children }
    setShown({ at, children, leaving, progress: new Animated.Value(0) })
  } else if (shown.children !== children) {
    setShown({ ...shown, children })
  }

  const { leaving, progress } = shown
  const moving = leaving !== null
  useEffect(() => {
    if (!moving) return
    const animation = Animated.timing(progress, { toValue: 1, ...(fades ? FADE : SLIDE) })
    animation.start(({ finished }) => {
      if (finished) setShown((now) => (now.progress === progress ? { ...now, leaving: null } : now))
    })
    return () => animation.stop()
  }, [moving, progress, fades])

  // Otherwise the keyboard stays until the field is gone. A browser has already
  // moved on to the next screen's field here, and would lose that.
  const from = leaving?.at
  useLayoutEffect(() => {
    if (from !== undefined && Platform.OS !== "web") Keyboard.dismiss()
  }, [from])

  const forward = leaving === null || order.indexOf(leaving.at) < order.indexOf(shown.at)
  const scenes: ReadonlyArray<Scene<At>> =
    leaving === null ? [shown] : forward ? [leaving, shown] : [shown, leaving]

  return (
    <View style={{ flex: 1, overflow: "hidden" }}>
      {scenes.map((scene) => {
        const leaves = scene === leaving
        const onTop = scene === scenes.at(-1)
        const away = fades ? 0 : (onTop ? 1 : -UNDER) * width
        const hidden = fades && onTop ? 0 : 1
        const translateX = progress.interpolate({
          inputRange: [0, 1],
          outputRange: leaves ? [0, away] : [away, 0],
        })
        const opacity = progress.interpolate({
          inputRange: [0, 1],
          outputRange: leaves ? [1, hidden] : [hidden, 1],
        })
        return (
          <Animated.View
            key={scene.at}
            pointerEvents={leaves ? "none" : "auto"}
            accessibilityElementsHidden={leaves}
            importantForAccessibility={leaves ? "no-hide-descendants" : "auto"}
            style={[StyleSheet.absoluteFill, { opacity, transform: [{ translateX }] }]}
          >
            {scene.children}
          </Animated.View>
        )
      })}
    </View>
  )
}

/** Some people get dizzy from movement and turn it off in the phone's settings. */
function useReducedMotion() {
  const [reduced, setReduced] = useState(false)
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduced)
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduced)
    return () => subscription.remove()
  }, [])
  return reduced
}
