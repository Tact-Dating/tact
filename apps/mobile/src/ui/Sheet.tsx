import {
  createContext,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useState,
} from "react"
import {
  Animated,
  Easing,
  Keyboard,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { useTexts } from "../texts/useTexts.ts"
import { useBack } from "../useBack.ts"
import { LinkButton, MainButton } from "./Button.tsx"
import { EDGE, TornEdge } from "./Paper.tsx"
import { On, useSurface } from "./surface.tsx"
import { Problem, Text } from "./Text.tsx"
import { colors } from "./theme.ts"
import { useReducedMotion } from "./useReducedMotion.ts"
import { useSecondsLeft } from "./useSecondsLeft.ts"

/** How long the last question makes people wait. */
const BLOCKED_SECONDS = 5

const UP = { duration: 380, easing: Easing.bezier(0.32, 0.72, 0, 1), useNativeDriver: true }
const DOWN = { duration: 240, easing: Easing.bezier(0.4, 0, 1, 1), useNativeDriver: true }

interface SheetProps {
  /** What a tap next to the sheet does, for screen readers. */
  readonly close: string
  readonly onClose: () => void
  readonly children: ReactNode
}
interface Placed extends SheetProps {
  readonly id: string
  readonly leaving: boolean
}

const Place = createContext<Dispatch<SetStateAction<ReadonlyArray<Placed>>>>(() => undefined)

/**
 * Draws the sheets over the whole app. A sheet can slide down here although the
 * screen that opened it has already taken it away, or is gone itself.
 */
export function SheetPlace({ children }: { children: ReactNode }) {
  const [sheets, setSheets] = useState<ReadonlyArray<Placed>>([])
  const takeAway = useCallback(
    (gone: string) => setSheets((all) => all.filter(({ id }) => id !== gone)),
    [],
  )
  return (
    <Place.Provider value={setSheets}>
      {children}
      {sheets.map((sheet) => (
        <SlidingSheet key={sheet.id} {...sheet} onGone={takeAway} />
      ))}
    </Place.Provider>
  )
}

/**
 * What comes up from the bottom of the screen. Everything that does so stands on
 * this one, so that it looks the same. For a plain question with two answers there
 * is `Sheet`. It can't be pulled, so it has no handle.
 *
 * It lies under a `Modal`, so don't open one from inside a `Modal`.
 */
export function BottomSheet({ close, onClose, children }: SheetProps) {
  const id = useId()
  const setSheets = useContext(Place)
  useLayoutEffect(() => {
    const sheet = { id, close, onClose, children, leaving: false }
    setSheets((all) =>
      all.some((each) => each.id === id)
        ? all.map((each) => (each.id === id ? sheet : each))
        : [...all, sheet],
    )
  }, [setSheets, id, close, onClose, children])
  useLayoutEffect(
    () => () =>
      setSheets((all) => all.map((each) => (each.id === id ? { ...each, leaving: true } : each))),
    [setSheets, id],
  )
  return null
}

function SlidingSheet({
  id,
  close,
  onClose,
  leaving,
  onGone,
  children,
}: Placed & { onGone: (id: string) => void }) {
  const insets = useSafeAreaInsets()
  const window = useWindowDimensions()
  const fades = useReducedMotion()
  const [progress] = useState(() => new Animated.Value(0))
  // It starts below the screen, and moves once it is known how high it is.
  const [height, setHeight] = useState<number | null>(null)
  const ready = height !== null
  useBack(leaving ? undefined : onClose)

  useEffect(() => Keyboard.dismiss(), [])
  useEffect(() => {
    if (!ready || leaving) return
    const animation = Animated.timing(progress, { toValue: 1, ...UP })
    animation.start()
    return () => animation.stop()
  }, [ready, leaving, progress])
  useEffect(() => {
    if (!leaving) return
    Animated.timing(progress, { toValue: 0, ...DOWN }).start(() => onGone(id))
  }, [leaving, progress, onGone, id])

  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [fades ? 0 : (height ?? window.height) + EDGE, 0],
  })
  return (
    <KeyboardAvoidingView
      behavior="padding"
      pointerEvents={leaving ? "none" : "auto"}
      accessibilityViewIsModal={!leaving}
      style={[StyleSheet.absoluteFill, { justifyContent: "flex-end" }]}
    >
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: progress }]}>
        <Pressable
          accessibilityLabel={close}
          onPress={onClose}
          style={{ flex: 1, backgroundColor: colors.shade }}
        />
      </Animated.View>
      <Animated.View
        onLayout={({ nativeEvent }) => setHeight(nativeEvent.layout.height)}
        style={{
          width: "100%",
          maxWidth: 480,
          maxHeight: window.height - insets.top - 12,
          flexShrink: 1,
          alignSelf: "center",
          backgroundColor: colors.paper,
          boxShadow: "0 -4px 10px rgba(10,30,27,0.24)",
          opacity: fades ? progress : 1,
          transform: [{ translateY }],
        }}
      >
        <TornEdge color={colors.paper} fiber={false} style={{ top: 1 - EDGE }} />
        <ScrollView
          alwaysBounceVertical={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            gap: 8,
            paddingTop: 26,
            paddingHorizontal: 24,
            paddingBottom: insets.bottom + 16,
          }}
        >
          <On surface="paper">{children}</On>
        </ScrollView>
      </Animated.View>
    </KeyboardAvoidingView>
  )
}

/** A question that comes up from the bottom of the screen. */
export function Sheet({
  title,
  action,
  keep,
  waiting,
  problem,
  onAction,
  onClose,
  text,
  danger = false,
  blocked,
}: {
  title: string
  action: string
  /** The way out, in words that say what happens then. */
  keep: string
  waiting: boolean
  problem: string | null
  onAction: () => void
  onClose: () => void
  text: string
  /** The action can't be undone, so staying is the main button. */
  danger?: boolean
  /**
   * For the last of two questions, together with `danger`. The action says this for a few
   * seconds, and can't be pressed until then. It also stands above the way out, so tapping
   * twice on the same place in the first question doesn't do it.
   */
  blocked?: (seconds: number) => string
}) {
  const texts = useTexts()
  const dangerous = (
    <DangerousAction label={action} blocked={blocked} waiting={waiting} onPress={onAction} />
  )
  return (
    <BottomSheet close={keep} onClose={onClose}>
      <Text look="step" accessibilityRole="header">
        {title}
      </Text>
      <Text color="soft" style={{ marginBottom: 14 }}>
        {text}
      </Text>
      <Problem text={problem} />
      {danger ? (
        <>
          {blocked && dangerous}
          <MainButton label={keep} disabled={waiting} onPress={onClose} />
          {!blocked && dangerous}
        </>
      ) : (
        <>
          <MainButton label={action} waiting={waiting && texts.loading.moment} onPress={onAction} />
          <LinkButton label={keep} onPress={onClose} style={{ alignSelf: "center" }} />
        </>
      )}
    </BottomSheet>
  )
}

function DangerousAction({
  label,
  blocked,
  waiting,
  onPress,
}: {
  label: string
  blocked: ((seconds: number) => string) | undefined
  waiting: boolean
  onPress: () => void
}) {
  const texts = useTexts()
  const seconds = useSecondsLeft(blocked ? BLOCKED_SECONDS : 0)
  if (!blocked) {
    return (
      <LinkButton
        danger
        label={waiting ? texts.loading.moment : label}
        disabled={waiting}
        onPress={onPress}
        style={{ alignSelf: "center" }}
      />
    )
  }
  return seconds > 0 ? (
    <Countdown label={blocked(seconds)} />
  ) : (
    <MainButton
      label={label}
      waiting={waiting && texts.loading.moment}
      onPress={onPress}
      style={{ backgroundColor: colors.brick }}
    />
  )
}

/** Stands in the place of the button and fills up until that one comes. */
function Countdown({ label }: { label: string }) {
  const { tile } = useSurface()
  const [width, setWidth] = useState(0)
  const [passed] = useState(() => new Animated.Value(0))
  useEffect(() => {
    const animation = Animated.timing(passed, {
      toValue: 1,
      duration: BLOCKED_SECONDS * 1000,
      easing: Easing.linear,
      useNativeDriver: true,
    })
    animation.start()
    return () => animation.stop()
  }, [passed])
  const translateX = passed.interpolate({ inputRange: [0, 1], outputRange: [-width, 0] })
  return (
    <View
      accessible
      accessibilityRole="button"
      accessibilityState={{ disabled: true }}
      onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
      style={{
        minHeight: 56,
        paddingHorizontal: 20,
        borderRadius: 28,
        overflow: "hidden",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: tile,
      }}
    >
      {width > 0 && (
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: colors.peach, opacity: 0.7, transform: [{ translateX }] },
          ]}
        />
      )}
      <Text look="strong" style={{ textAlign: "center" }}>
        {label}
      </Text>
    </View>
  )
}
