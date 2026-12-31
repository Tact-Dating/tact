import type { ChatClip } from "@tact/api"
import { useEventListener } from "expo"
import { useVideoPlayer, VideoView } from "expo-video"
import {
  type ComponentRef,
  type ReactNode,
  type RefObject,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native"
import { GestureDetector, GestureStateManager, usePanGesture } from "react-native-gesture-handler"
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated"
import { scheduleOnRN } from "react-native-worklets"
import { useTexts } from "../texts/useTexts.ts"
import { Appear } from "../ui/Appear.tsx"
import { EdgeLine } from "../ui/EdgeLine.tsx"
import { Eye, Play, SoundOff } from "../ui/icons.tsx"
import { OverBlur } from "../ui/OverBlur.tsx"
import { On } from "../ui/surface.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"
import { clock } from "../video/cut.ts"
import { isOnRing, partAt, slideTo } from "./circle.ts"
import { Stamp } from "./Receipt.tsx"
import { Ring } from "./Ring.tsx"
import type { Mark } from "./thread.ts"

const SMALL = 200
/** As large as the screen allows, with the ring around it. */
const LARGEST = 344
/** Between the video and the outer edge of the ring. */
const EDGE = 16
/** Of the line that shows how much is sent or loaded. */
const LINE = 4
const GROWS = { duration: 260, easing: Easing.out(Easing.cubic) }
/** Farther than this, a finger is not just pressing any more. */
const PRESS = 6
/** On the video, for its length and for when it was sent. */
const PILL = {
  position: "absolute",
  flexDirection: "row",
  alignItems: "center",
  gap: 4,
  height: 26,
  paddingHorizontal: 10,
  borderRadius: 13,
  backgroundColor: colors.label,
  pointerEvents: "none",
} as const
/** After a jump, a player still tells for a moment where it was before. In milliseconds. */
const SETTLES = 300

/**
 * A round video. It moves without sound while it is small. A tap makes it large and plays
 * it from the start with sound, another one pauses it, and a finger on the ring goes back
 * or forward. At its end, or when something else is played, it gets small again.
 */
export function CircleBubble({
  uri,
  seconds,
  state = "shown",
  mine,
  sent = 1,
  sentAt,
  mark = null,
  blur,
  visible,
  playing,
  othersPlay,
  onPlay,
  onGrow,
}: {
  uri: string
  seconds: number
  state?: ChatClip["state"]
  mine: boolean
  /** How much of an own one is sent, from 0 to 1. Null when it stopped. */
  sent?: number | null
  /** When it was sent. Null until the server has it. */
  sentAt: number | null
  /** How far an own one got. */
  mark?: Mark | null
  /** Shown until its first picture is there. */
  blur: string | null
  /** Nothing is loaded for one that is scrolled away. */
  visible: boolean
  playing: boolean
  /** Another message can be heard right now. */
  othersPlay: boolean
  onPlay: (play: boolean) => void
  /** It is about to get this high. */
  onGrow: (circle: ComponentRef<typeof View>, size: number) => void
}) {
  const texts = useTexts()
  const { width } = useWindowDimensions()
  const large = Math.min(LARGEST, width - 32)
  const [revealed, setRevealed] = useState(mine)
  const [open, setOpen] = useState(false)
  if (open && (!visible || othersPlay)) setOpen(false)
  // An own one goes on from the phone until the one from the server can take its place.
  const [shown, setShown] = useState(uri)
  const [ready, setReady] = useState<string | null>(null)
  /** It is there and moves. */
  const [seen, setSeen] = useState(false)
  if (seen && !visible) setSeen(false)
  const at = useRef(0)
  const [done, setDone] = useState(0)
  /** Where a finger holds it, from 0 to 1. */
  const [held, setHeld] = useState<number | null>(null)
  if (shown !== uri && ((ready === uri && !open) || !visible)) setShown(uri)

  const box = useRef<ComponentRef<typeof View>>(null)
  // Scrolled away it must not go on, and not start again by itself on the way back.
  useEffect(() => {
    if (playing && !visible) onPlay(false)
  }, [playing, visible, onPlay])

  const size = useSharedValue(SMALL)
  useEffect(() => {
    size.set(withTiming(open ? large : SMALL, GROWS))
  }, [size, open, large])
  const room = useAnimatedStyle(() => ({ width: size.get(), height: size.get() }))
  const drawn = large - 2 * EDGE
  // The video always has its full size and is only drawn smaller, so it never has to be laid
  // out again on the way. While it is small, it takes the room of the ring too.
  const scaled = useAnimatedStyle(() => ({
    transform: [{ scale: interpolate(size.get(), [SMALL, large], [SMALL / drawn, 1], "clamp") }],
  }))
  const ringed = useAnimatedStyle(() => ({
    opacity: interpolate(size.get(), [SMALL, large], [0, 1], "clamp"),
    transform: [{ scale: size.get() / large }],
  }))
  const slide = useSlide(open, large, setHeld)

  const label = [
    mine ? texts.clips.yours.circle : texts.clips.theirs.circle,
    clock(seconds),
    ...(mark === null ? [] : [texts.receipts[mark]]),
  ].join(", ")
  const side = mine ? "flex-end" : "flex-start"

  if (state === "checking" || state === "refused") {
    return (
      <Disc size={SMALL} style={{ alignSelf: side }}>
        <Text look="small" color="soft" style={{ padding: 20, textAlign: "center" }}>
          {texts.clips[state]}
        </Text>
      </Disc>
    )
  }
  if (state === "blurred" && !revealed) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${texts.feed.tapToSee}`}
        onPress={() => setRevealed(true)}
        style={{ alignSelf: side }}
      >
        <Disc size={SMALL}>
          <Eye />
          <Text look="label">{texts.feed.tapToSee}</Text>
        </Disc>
      </Pressable>
    )
  }

  const press = () => {
    // A finger that slid along the ring didn't tap.
    if (slide.isSliding.get()) return
    if (!open) {
      setOpen(true)
      setDone(0)
      if (box.current) onGrow(box.current, large)
    }
    onPlay(!playing)
  }
  // Its line gets thinner with the video.
  const thickness = (LINE * drawn) / SMALL
  return (
    <Animated.View
      ref={box}
      collapsable={false}
      style={[{ alignSelf: side, opacity: sent === null ? 0.55 : 1 }, room]}
    >
      <GestureDetector gesture={slide.gesture}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${label}, ${playing ? texts.video.pause : texts.video.play}`}
          onPress={press}
          style={{ flex: 1, alignItems: "center", justifyContent: "center" }}
        >
          <Animated.View style={[{ position: "absolute", width: large, height: large }, ringed]}>
            <Ring size={large} done={held ?? done} color={colors.pine} rest={colors.mint} knob />
          </Animated.View>
          <Animated.View style={[{ position: "absolute" }, scaled]}>
            <Disc size={drawn}>
              <OverBlur blur={blur} seen={seen}>
                {visible && shown !== uri && (
                  <Film key={uri} uri={uri} at={at} behind onReady={() => setReady(uri)} />
                )}
                {visible && (
                  <Film
                    key={shown}
                    uri={shown}
                    at={at}
                    open={open}
                    runs={!open || playing}
                    held={held}
                    onSeen={() => setSeen(true)}
                    onDone={setDone}
                    onEnd={() => {
                      setOpen(false)
                      onPlay(false)
                    }}
                  />
                )}
              </OverBlur>
              {visible && !seen && (
                <EdgeLine radius={drawn / 2} thickness={thickness} color={colors.butter} />
              )}
              {sent !== null && sent < 1 && (
                <EdgeLine
                  radius={drawn / 2}
                  thickness={thickness}
                  color={colors.butter}
                  done={sent}
                />
              )}
            </Disc>
          </Animated.View>
          {open && !playing && held === null && (
            <Appear scale={0.6} style={{ pointerEvents: "none" }}>
              <View
                style={{
                  width: 72,
                  height: 72,
                  borderRadius: 36,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: colors.butter,
                }}
              >
                <Play />
              </View>
            </Appear>
          )}
          <View style={[PILL, open ? { bottom: 34 } : { left: 0, bottom: 0 }]}>
            <On surface="pine">
              {!open && <SoundOff size={16} />}
              <Text look="small" style={{ fontVariant: ["tabular-nums"] }}>
                {clock(open ? (held ?? done) * seconds : seconds)}
              </Text>
            </On>
          </View>
          {sentAt !== null && (
            <Appear style={[PILL, { right: 0, bottom: 0 }]}>
              <On surface="pine">
                <Stamp at={sentAt} {...(mark !== null && { mark })} />
              </On>
            </Appear>
          )}
        </Pressable>
      </GestureDetector>
    </Animated.View>
  )
}

/** A finger on the ring. The middle stays free for taps, and for scrolling the chat. */
function useSlide(open: boolean, size: number, onHeld: (part: number | null) => void) {
  const isSliding = useSharedValue(false)
  const part = useSharedValue(0)
  const gesture = usePanGesture({
    enabled: open,
    minDistance: PRESS,
    maxPointers: 1,
    onTouchesDown: ({ handlerTag, allTouches }) => {
      "worklet"
      isSliding.set(false)
      const touch = allTouches[0]
      if (touch && !isOnRing(touch.x, touch.y, size)) GestureStateManager.fail(handlerTag)
    },
    onActivate: ({ x, y }) => {
      "worklet"
      isSliding.set(true)
      part.set(partAt(x, y, size))
      scheduleOnRN(onHeld, part.get())
    },
    onUpdate: ({ x, y }) => {
      "worklet"
      if (!isSliding.get()) return
      part.set(slideTo(part.get(), partAt(x, y, size)))
      scheduleOnRN(onHeld, part.get())
    },
    onDeactivate: () => {
      "worklet"
      scheduleOnRN(onHeld, null)
    },
  })
  return useMemo(() => ({ gesture, isSliding }), [gesture, isSliding])
}

const Disc = ({
  size,
  style,
  children,
}: {
  size: number
  style?: { alignSelf: "flex-start" | "flex-end" }
  children: ReactNode
}) => (
  <View
    style={[
      {
        width: size,
        height: size,
        borderRadius: size / 2,
        overflow: "hidden",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        backgroundColor: colors.mint,
      },
      style,
    ]}
  >
    {children}
  </View>
)

function Film({
  uri,
  at,
  open = false,
  runs = true,
  held = null,
  behind = false,
  onSeen,
  onReady,
  onDone,
  onEnd,
}: {
  uri: string
  /** The second that the one in front shows. */
  at: RefObject<number>
  /** With sound, and only once. */
  open?: boolean
  runs?: boolean
  /** Where a finger holds it, from 0 to 1. */
  held?: number | null
  /** It gets ready behind another one, and starts where that one is. */
  behind?: boolean
  /** Its first picture is ready, and time goes on. */
  onSeen?: () => void
  onReady?: () => void
  /** How far it is, from 0 to 1. */
  onDone?: (done: number) => void
  onEnd?: () => void
}) {
  const [seen, setSeen] = useState(false)
  const player = useVideoPlayer(uri, (player) => {
    player.loop = true
    player.muted = true
    // The music of the person who looks goes on.
    player.audioMixingMode = "mixWithOthers"
    player.timeUpdateEventInterval = 0.1
    player.play()
  })
  const was = useRef({ open: false, held: null as number | null, letGoAt: 0 })
  useEffect(() => {
    if (was.current.open === open) return
    was.current.open = open
    player.loop = !open
    player.muted = !open
    player.audioMixingMode = open ? "doNotMix" : "mixWithOthers"
    player.currentTime = 0
    was.current.letGoAt = Date.now()
  }, [player, open])
  useEffect(() => {
    if (held === null) {
      if (was.current.held !== null) was.current.letGoAt = Date.now()
    } else {
      // At the very end it would be over under the finger.
      const time = Math.min(held * player.duration, player.duration - 0.1)
      player.currentTime = Math.max(0, time)
      onDone?.(held)
    }
    was.current.held = held
  }, [player, held, onDone])
  const moves = runs && held === null
  // Also after `open` changed, because a player stops at the end of a film.
  // biome-ignore lint/correctness/useExhaustiveDependencies: see above
  useEffect(() => {
    if (moves) player.play()
    else player.pause()
  }, [player, moves, open])
  useEventListener(player, "timeUpdate", ({ currentTime }) => {
    if (seen && currentTime > 0) onSeen?.()
    if (!behind) at.current = currentTime
    // The first pictures after the jump are there.
    else if (seen && currentTime > at.current - 0.5) onReady?.()
    if (open && held === null && Date.now() - was.current.letGoAt > SETTLES)
      onDone?.(currentTime / Math.max(1, player.duration))
  })
  useEventListener(player, "playToEnd", () => {
    if (open && held === null) onEnd?.()
  })
  return (
    <VideoView
      player={player}
      nativeControls={false}
      contentFit="cover"
      playsInline
      // Two lie over each other for a moment, and Android can stack only this kind.
      surfaceType="textureView"
      onFirstFrameRender={() => {
        if (behind) player.currentTime = at.current
        setSeen(true)
      }}
      style={StyleSheet.absoluteFill}
    />
  )
}
