import { type ReactNode, useCallback, useEffect, useState } from "react"
import {
  Keyboard,
  KeyboardAvoidingView,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native"
import {
  GestureDetector,
  GestureStateManager,
  useNativeGesture,
  usePanGesture,
} from "react-native-gesture-handler"
import Animated, {
  Easing,
  measure,
  ReduceMotion,
  scrollTo,
  useAnimatedRef,
  useAnimatedStyle,
  useScrollOffset,
  useSharedValue,
  withTiming,
} from "react-native-reanimated"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import Svg, { Path } from "react-native-svg"
import { scheduleOnRN } from "react-native-worklets"
import { useNeedsInternet } from "../offline/Notes.tsx"
import { useTexts } from "../texts/useTexts.ts"
import { useBack } from "../useBack.ts"
import { BottomLink, MainButton } from "./Button.tsx"
import { closesAfter } from "./closesAfter.ts"
import { type StillPart, StillParts } from "./HoldsStill.tsx"
import { EDGE, TornEdge } from "./Paper.tsx"
import { type Standing, usePlaced } from "./Place.tsx"
import { bottomSpace } from "./space.ts"
import { On, useSurface } from "./surface.tsx"
import { Problem, Text } from "./Text.tsx"
import { colors } from "./theme.ts"
import { useSecondsLeft } from "./useSecondsLeft.ts"

/** How long the last question makes people wait. */
const BLOCKED_SECONDS = 5

// The sheet fades for people who turned movement off, which is why it may move here.
const reduceMotion = ReduceMotion.Never
const UP = { duration: 380, easing: Easing.bezier(0.32, 0.72, 0, 1), reduceMotion }
const DOWN = { duration: 240, easing: Easing.bezier(0.4, 0, 1, 1), reduceMotion }
/** After a finger let go of it, so it goes on as fast as it was. */
const GO_ON = { duration: 220, easing: Easing.out(Easing.quad), reduceMotion }
const BACK = { duration: 260, easing: Easing.out(Easing.cubic) }

/** A finger that moves farther than this isn't pressing something any more. */
const PRESS = 10
/** The strip at the top. From there, a sheet can always be pulled. */
const HANDLE = { width: 120, height: 44 } as const
const STRIP =
  "M0 0.7L6.6 0.4L13.2 1.4L19.7 0.2L26.3 1.2L32.8 0.8L39.4 0.1L46 1.1L44.6 4.5L46 8.1L39.4 8.8L32.8 8.8L26.3 8.1L19.7 7.2L13.2 8.7L6.6 8.5L0 7.6L1.4 4.5Z"
/** How far one goes along that has to stay. */
const GIVES = 28

interface SheetProps {
  /** What the handle and a tap next to the sheet do, for screen readers. */
  readonly close: string
  readonly onClose: () => void
  /** It can't be closed now, because something is on its way that closing wouldn't stop. */
  readonly stays?: boolean
  readonly children: ReactNode
}

/**
 * What comes up from the bottom of the screen. Everything that does so stands on
 * this one, so that it looks the same. For a plain question with two answers there
 * is `Sheet`.
 *
 * A swipe down, a tap on its handle or next to it, and Android's back button all call
 * `onClose`, so that has to be the way out that changes nothing. It needs no "Not now" or
 * "Back" of its own, only the answers to a question. Keep what someone typed for the next time. What
 * needs the finger for itself, like a slider, goes in `HoldsStill`.
 *
 * It lies under a `Modal`, so don't open one from inside a `Modal`.
 */
export function BottomSheet({ close, onClose, stays = false, children }: SheetProps) {
  const draw = useCallback(
    (standing: Standing) => (
      <SlidingSheet {...standing} close={close} onClose={onClose} stays={stays}>
        {children}
      </SlidingSheet>
    ),
    [close, onClose, stays, children],
  )
  usePlaced("sheet", draw)
  return null
}

const nothing = () => undefined

function SlidingSheet({
  close,
  onClose,
  stays = false,
  leaving,
  fades,
  onGone,
  children,
}: SheetProps & Standing) {
  const insets = useSafeAreaInsets()
  const window = useWindowDimensions()
  const progress = useSharedValue(0)
  // It starts below the screen, and moves once it is known how high it is.
  const [height, setHeight] = useState<number | null>(null)
  const ready = height !== null
  const way = (height ?? window.height) + EDGE
  const leave = stays ? nothing : onClose
  useBack(leaving ? undefined : leave)
  const { gesture, scrolling, scroller, pulled, thrown, addPart } = usePull({
    enabled: !leaving,
    stays,
    height: way,
    onClose: leave,
  })

  useEffect(() => Keyboard.dismiss(), [])
  useEffect(() => {
    if (ready && !leaving) progress.set(withTiming(1, UP))
  }, [ready, leaving, progress])
  useEffect(() => {
    if (!leaving) return
    Keyboard.dismiss()
    progress.set(
      withTiming(0, thrown.get() ? GO_ON : DOWN, (finished) => {
        if (finished) scheduleOnRN(onGone)
      }),
    )
  }, [leaving, progress, thrown, onGone])

  const shade = useAnimatedStyle(() => ({
    opacity: progress.get() * (1 - Math.min(1, pulled.get() / way)),
  }))
  const sheet = useAnimatedStyle(() => ({
    opacity: fades ? progress.get() : 1,
    transform: [{ translateY: (fades ? 0 : (1 - progress.get()) * way) + pulled.get() }],
  }))
  return (
    <KeyboardAvoidingView
      behavior="padding"
      pointerEvents={leaving ? "none" : "auto"}
      accessibilityViewIsModal={!leaving}
      onAccessibilityEscape={leave}
      style={[StyleSheet.absoluteFill, { justifyContent: "flex-end" }]}
    >
      <Animated.View style={[StyleSheet.absoluteFill, shade]}>
        {/* Screen readers have the handle. */}
        <Pressable
          accessible={false}
          aria-hidden
          tabIndex={-1}
          onPress={leave}
          style={{ flex: 1, backgroundColor: colors.shade }}
        />
      </Animated.View>
      <GestureDetector gesture={gesture}>
        <Animated.View
          onLayout={({ nativeEvent }) => setHeight(nativeEvent.layout.height)}
          style={[
            {
              width: "100%",
              maxWidth: 480,
              maxHeight: window.height - insets.top - 12,
              flexShrink: 1,
              alignSelf: "center",
              backgroundColor: colors.paper,
            },
            sheet,
          ]}
        >
          <TornEdge color={colors.paper} fiber={false} style={{ top: 1 - EDGE }} />
          <Handle label={close} disabled={stays} onPress={leave} />
          <GestureDetector gesture={scrolling}>
            <Animated.ScrollView
              ref={scroller}
              // At the top it is the sheet that moves.
              bounces={false}
              overScrollMode="never"
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{
                gap: 8,
                paddingTop: 4,
                paddingHorizontal: 24,
                paddingBottom: bottomSpace(insets),
              }}
            >
              <StillParts.Provider value={addPart}>
                <On surface="paper">{children}</On>
              </StillParts.Provider>
            </Animated.ScrollView>
          </GestureDetector>
        </Animated.View>
      </GestureDetector>
    </KeyboardAvoidingView>
  )
}

/** A torn strip of paper. It stays in its place when the content scrolls. */
const Handle = (props: { label: string; disabled: boolean; onPress: () => void }) => (
  <Pressable
    accessibilityRole="button"
    accessibilityLabel={props.label}
    disabled={props.disabled}
    onPress={props.onPress}
    style={{ ...HANDLE, alignSelf: "center", alignItems: "center", justifyContent: "center" }}
  >
    <Svg width={46} height={9} style={{ transform: [{ rotate: "-1.5deg" }] }}>
      <Path d={STRIP} fill={colors.handle} />
    </Svg>
  </Pressable>
)

/**
 * Lets a finger pull the sheet down: from its handle, or from anywhere while nothing
 * in it is scrolled.
 */
function usePull({
  enabled,
  stays,
  height,
  onClose,
}: {
  enabled: boolean
  stays: boolean
  height: number
  onClose: () => void
}) {
  const scroller = useAnimatedRef<Animated.ScrollView>()
  const scrolled = useScrollOffset(scroller)
  /** How far the sheet is under its place. */
  const pulled = useSharedValue(0)
  const thrown = useSharedValue(false)
  const touchedAt = useSharedValue(0)
  /** Where the content stands while the sheet moves. Null while it doesn't. */
  const held = useSharedValue<number | null>(null)
  const [parts, setParts] = useState<ReadonlyArray<StillPart>>([])
  const addPart = useCallback((part: StillPart) => {
    setParts((all) => [...all, part])
    return () => setParts((all) => all.filter((each) => each !== part))
  }, [])

  const gesture = usePanGesture({
    enabled,
    maxPointers: 1,
    activeOffsetY: PRESS,
    failOffsetY: -PRESS,
    failOffsetX: [-PRESS * 1.5, PRESS * 1.5],
    onBegin: ({ handlerTag, absoluteX: x, absoluteY: y, y: fromTop }) => {
      "worklet"
      touchedAt.set(fromTop)
      for (const part of parts) {
        const at = measure(part)
        if (at === null) continue
        const isIn =
          x >= at.pageX && x <= at.pageX + at.width && y >= at.pageY && y <= at.pageY + at.height
        if (isIn) return GestureStateManager.fail(handlerTag)
      }
    },
    onActivate: () => {
      "worklet"
      const pulls = scrolled.get() <= 0 || touchedAt.get() < HANDLE.height
      held.set(pulls ? scrolled.get() : null)
    },
    onUpdate: ({ translationY }) => {
      "worklet"
      const at = held.get()
      if (at === null) return
      const way = Math.max(0, translationY)
      pulled.set(stays ? GIVES * (1 - Math.exp(-way / 120)) : way)
      scrollTo(scroller, 0, at, false)
    },
    onDeactivate: ({ velocityY, canceled }) => {
      "worklet"
      if (held.get() === null) return
      held.set(null)
      const speed = canceled ? 0 : velocityY
      if (!stays && !canceled && closesAfter({ pulled: pulled.get(), height, speed })) {
        thrown.set(true)
        scheduleOnRN(onClose)
      } else pulled.set(withTiming(0, BACK))
    },
  })
  const scrolling = useNativeGesture({ simultaneousWith: gesture })
  return { gesture, scrolling, scroller, pulled, thrown, addPart }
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
  asks = false,
  danger = false,
  needsInternet = false,
  blocked,
}: {
  title: string
  action: string
  /** The way out, in words that say what happens then. The handle says them to screen readers. */
  keep: string
  /** `keep` is an answer, so it can also be read and pressed under the action. */
  asks?: boolean
  waiting: boolean
  problem: string | null
  onAction: () => void
  onClose: () => void
  text: string
  /** The action can't be undone, so staying is the main button. */
  danger?: boolean
  /** The action has to reach the server right away. */
  needsInternet?: boolean
  /**
   * For the last of two questions, together with `danger`. The action says this for a few
   * seconds, and can't be pressed until then. It also stands above the way out, so tapping
   * twice on the same place in the first question doesn't do it.
   */
  blocked?: (seconds: number) => string
}) {
  const texts = useTexts()
  const internet = useNeedsInternet()
  const isBlocked = needsInternet && internet.blocked
  const dangerous = (
    <DangerousAction
      label={action}
      blocked={blocked}
      disabled={isBlocked}
      waiting={waiting}
      onPress={onAction}
    />
  )
  return (
    <BottomSheet close={keep} onClose={onClose} stays={danger && waiting}>
      <Text look="step" accessibilityRole="header">
        {title}
      </Text>
      <Text color="soft" style={{ marginBottom: 14 }}>
        {text}
      </Text>
      {isBlocked ? internet.note : <Problem text={problem} />}
      {danger ? (
        <>
          {blocked && dangerous}
          <MainButton label={keep} disabled={waiting} onPress={onClose} />
          {!blocked && dangerous}
        </>
      ) : (
        <>
          <MainButton
            label={action}
            disabled={isBlocked}
            waiting={waiting && texts.loading.moment}
            onPress={onAction}
          />
          {asks && <BottomLink label={keep} onPress={onClose} />}
        </>
      )}
    </BottomSheet>
  )
}

function DangerousAction({
  label,
  blocked,
  disabled,
  waiting,
  onPress,
}: {
  label: string
  blocked: ((seconds: number) => string) | undefined
  disabled: boolean
  waiting: boolean
  onPress: () => void
}) {
  const texts = useTexts()
  const seconds = useSecondsLeft(blocked ? BLOCKED_SECONDS : 0)
  if (!blocked) {
    return (
      <BottomLink
        danger
        label={waiting ? texts.loading.moment : label}
        disabled={waiting || disabled}
        onPress={onPress}
      />
    )
  }
  return seconds > 0 ? (
    <Countdown label={blocked(seconds)} />
  ) : (
    <MainButton
      label={label}
      disabled={disabled}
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
  const passed = useSharedValue(0)
  useEffect(() => {
    passed.set(
      withTiming(1, { duration: BLOCKED_SECONDS * 1000, easing: Easing.linear, reduceMotion }),
    )
  }, [passed])
  const filling = useAnimatedStyle(() => ({
    transform: [{ translateX: (passed.get() - 1) * width }],
  }))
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
            { backgroundColor: colors.peach, opacity: 0.7 },
            filling,
          ]}
        />
      )}
      <Text look="strong" style={{ textAlign: "center" }}>
        {label}
      </Text>
    </View>
  )
}
