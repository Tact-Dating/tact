import { type ClipKind, MAX_MESSAGE_LENGTH } from "@tact/api"
import { type ComponentRef, type RefObject, useEffect, useMemo, useRef, useState } from "react"
import { Linking, PanResponder, Platform, Pressable, TextInput, View } from "react-native"
import Animated, {
  Easing,
  interpolateColor,
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated"
import { useTexts } from "../texts/useTexts.ts"
import { Appear } from "../ui/Appear.tsx"
import { Close, Lock, Microphone, Plus, SendArrow, VideoCamera } from "../ui/icons.tsx"
import { Text } from "../ui/Text.tsx"
import { colors, fonts, surfaces } from "../ui/theme.ts"
import { clock } from "../video/cut.ts"
import { Bars } from "./Bars.tsx"
import { clipSources } from "./ClipSource.tsx"
import { ContactSheet } from "./ContactSheet.tsx"
import type { Contact } from "./contact.ts"
import { Pulse } from "./Pulse.tsx"
import { loudNow, slideOf, type Way } from "./recording.ts"
import type { RecorderState, Recording } from "./useRecorder.ts"

/** A finger that stays this long on the button records. Shorter is a tap. In milliseconds. */
const HOLD_FOR = 180

const SOFT = surfaces.white.soft
/** For a button that can't be pressed right now. */
const OFF = surfaces.white.off

/** How the button grows, and how it gets back to its place. */
const SETTLES = { duration: 160, easing: Easing.out(Easing.cubic) }

const round = {
  width: 48,
  height: 48,
  borderRadius: 24,
  alignItems: "center",
  justifyContent: "center",
} as const

/** While blocked, typing still works. The text and a finished recording stay. */
export function Composer({
  field,
  blocked,
  recorder,
  name,
  contactIn,
  onSend,
  onAdd,
  onTyping,
}: {
  field: RefObject<ComponentRef<typeof TextInput> | null>
  blocked: boolean
  recorder: RecorderState
  /** Who gets the messages. */
  name: string | undefined
  /** What a text gives away, that people are asked about before it is sent. */
  contactIn: (text: string) => Contact | null
  onSend: (text: string) => void
  onAdd: () => void
  /** Whether the keyboard is there for this field. */
  onTyping: (typing: boolean) => void
}) {
  const texts = useTexts()
  const [draft, setDraft] = useState("")
  const [contact, setContact] = useState<Contact | null>(null)
  const [kind, setKind] = useState<ClipKind>("voice")
  /** Before that everything is where it belongs, and nothing has to appear. */
  const [used, setUsed] = useState(false)
  if (!used && (draft !== "" || kind !== "voice" || recorder.recording !== null)) setUsed(true)
  const text = draft.trim()
  const canSend = text !== "" && !blocked
  const { recording, note } = recorder
  /** How far the record button is from its place, to the left. */
  const x = useSharedValue(0)
  const send = () => {
    setContact(null)
    if (!canSend) return
    onSend(text)
    setDraft("")
  }
  const askOrSend = () => {
    const found = canSend ? contactIn(text) : null
    if (found === null) send()
    else setContact(found)
  }
  const VoiceSource = clipSources.voice

  return (
    <View>
      {contact !== null && (
        <ContactSheet
          contact={contact}
          {...(name !== undefined && { name })}
          onSend={send}
          onClose={() => setContact(null)}
        />
      )}
      {recording?.kind === "voice" && recording.clip === null && VoiceSource && (
        <VoiceSource stop={recording.after !== null} facing="front" {...recorder.source} />
      )}
      <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8 }}>
        {recording === null ? (
          <Appear
            still={!used}
            x={-12}
            style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "flex-end", gap: 8 }}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={texts.addMenu.open}
              disabled={blocked}
              onPress={onAdd}
              style={({ pressed }) => ({
                width: 40,
                height: 48,
                alignItems: "center",
                justifyContent: "center",
                opacity: pressed || blocked ? 0.5 : 1,
              })}
            >
              <Plus />
            </Pressable>
            <TextInput
              ref={field}
              accessibilityLabel={texts.chat.message}
              placeholder={texts.chat.message}
              placeholderTextColor={SOFT}
              selectionColor={colors.pine}
              keyboardAppearance="light"
              value={draft}
              onChangeText={setDraft}
              onFocus={() => onTyping(true)}
              onBlur={() => onTyping(false)}
              maxLength={MAX_MESSAGE_LENGTH}
              // In a browser Enter only sends from a one-line field.
              multiline={Platform.OS !== "web"}
              submitBehavior="submit"
              returnKeyType="send"
              onSubmitEditing={askOrSend}
              style={{
                flex: 1,
                minWidth: 0,
                minHeight: 48,
                maxHeight: 140,
                paddingHorizontal: 18,
                paddingVertical: 12,
                borderWidth: 1,
                borderColor: "#7D918F",
                borderRadius: 24,
                backgroundColor: colors.white,
                outlineStyle: "solid",
                outlineWidth: 0,
                fontFamily: fonts.text,
                fontSize: 16,
                color: colors.ink,
              }}
            />
          </Appear>
        ) : (
          <RecordingBar recording={recording} x={x} onCancel={recorder.cancel} />
        )}
        {draft === "" ? (
          <RecordButton
            kind={kind}
            onKind={setKind}
            disabled={blocked}
            recorder={recorder}
            used={used}
            x={x}
          />
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={texts.chat.send}
            disabled={!canSend}
            onPress={askOrSend}
            style={({ pressed }) => ({
              ...round,
              backgroundColor: canSend ? colors.pine : OFF,
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <Appear scale={0.6}>
              <SendArrow color={canSend ? colors.white : colors.ink} />
            </Appear>
          </Pressable>
        )}
      </View>
      {note !== null && recording === null && draft === "" && (
        <Note
          text={note === "hold" ? texts.clips.hold[kind] : texts.clips[note][kind]}
          onPress={note === "notAllowed" ? () => void Linking.openSettings() : undefined}
        />
      )}
    </View>
  )
}

/**
 * Says for a moment how the button works, or what is wrong. It lies over the empty
 * text field, so that nothing in the chat moves. A long one grows upwards.
 */
function Note({ text, onPress }: { text: string; onPress: (() => void) | undefined }) {
  return (
    <Appear
      y={8}
      style={{
        position: "absolute",
        left: 48,
        right: 56,
        bottom: 0,
        // Whoever taps on a hint wants to write.
        pointerEvents: onPress === undefined ? "none" : "auto",
      }}
    >
      <Pressable
        disabled={onPress === undefined}
        accessibilityRole={onPress === undefined ? "text" : "link"}
        onPress={onPress}
        style={{
          minHeight: 48,
          justifyContent: "center",
          paddingVertical: 10,
          paddingHorizontal: 18,
          borderRadius: 24,
          backgroundColor: colors.butter,
        }}
      >
        <Text look="small" accessibilityLiveRegion="polite">
          {text}
        </Text>
      </Pressable>
    </Appear>
  )
}

/** Stands in place of the text field. */
function RecordingBar({
  recording,
  x,
  onCancel,
}: {
  recording: Recording
  x: SharedValue<number>
  onCancel: () => void
}) {
  const texts = useTexts()
  const { free, seconds, levels, kind } = recording
  // Gone before the button lies over it.
  const leaves = useAnimatedStyle(() => ({ opacity: Math.max(0, 1 + x.get() / 40) }))
  const time = (
    <Text look="label" color={colors.white} style={{ fontSize: 15, fontVariant: ["tabular-nums"] }}>
      {clock(seconds)}
    </Text>
  )
  const dot = (
    <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.peach }} />
  )
  return (
    <Appear
      x={12}
      style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "flex-end", gap: 8 }}
    >
      {free && (
        <Appear scale={0.6}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={texts.clips.cancel}
            onPress={onCancel}
            style={({ pressed }) => ({
              ...round,
              backgroundColor: colors.mint,
              opacity: pressed ? 0.6 : 1,
            })}
          >
            <Close />
          </Pressable>
        </Appear>
      )}
      <View
        style={{
          flex: 1,
          minWidth: 0,
          minHeight: 48,
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          paddingHorizontal: 18,
          borderRadius: 24,
          backgroundColor: colors.brick,
        }}
      >
        {free ? (
          <>
            {recording.after === null && dot}
            {kind === "voice" ? (
              <Bars levels={levels.slice(-28)} color={colors.white} />
            ) : (
              <View style={{ flex: 1 }} />
            )}
            {time}
          </>
        ) : (
          <>
            {dot}
            {time}
            {kind === "voice" && <Bars levels={levels.slice(-9)} color={colors.white} />}
            <Animated.View style={[{ marginLeft: "auto", flexShrink: 0 }, leaves]}>
              <Text look="label" color={colors.white} numberOfLines={1} style={{ fontSize: 15 }}>
                {`‹ ${texts.clips.slide}`}
              </Text>
            </Animated.View>
          </>
        )}
      </View>
    </Appear>
  )
}

/**
 * Hold to record and let go to send. Sliding away cancels it or lets the finger go, and the button
 * goes with the finger. The paper around it grows with the voice.
 * A tap changes between voice messages and round videos.
 */
function RecordButton({
  kind,
  onKind,
  disabled,
  recorder,
  used,
  x,
}: {
  kind: ClipKind
  onKind: (kind: ClipKind) => void
  disabled: boolean
  recorder: RecorderState
  /** Whether a change of the button can be seen. */
  used: boolean
  x: SharedValue<number>
}) {
  const texts = useTexts()
  const { recording } = recorder
  const free = recording?.free === true
  const held = recording !== null && !free
  const other = kind === "voice" ? "circle" : "voice"
  const size = useSharedValue(1)
  const y = useSharedValue(0)
  useEffect(() => {
    size.set(withTiming(held ? 1.25 : 1, SETTLES))
    if (held) return
    x.set(withTiming(0, SETTLES))
    y.set(withTiming(0, SETTLES))
  }, [held, size, x, y])
  const placed = useAnimatedStyle(() => ({
    transform: [{ translateX: x.get() }, { translateY: y.get() }, { scale: size.get() }],
  }))
  const change = () => {
    onKind(other)
    recorder.hint()
  }

  // The finger can move on before the screen is drawn again, so it reads the newest.
  const now = useRef({ kind, recorder, change, disabled, free, held })
  useEffect(() => {
    now.current = { kind, recorder, change, disabled, free, held }
  })
  const finger = useRef<{
    timer?: ReturnType<typeof setTimeout>
    doing: "tap" | "hold" | null
    way: Way | null
  }>({ doing: null, way: null })
  useEffect(() => () => clearTimeout(finger.current.timer), [])

  const pan = useMemo(() => {
    const letGo = () => {
      clearTimeout(finger.current.timer)
      const { doing } = finger.current
      finger.current.doing = null
      return doing
    }
    return PanResponder.create({
      onStartShouldSetPanResponder: () => !now.current.disabled,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        finger.current.doing = "tap"
        finger.current.way = null
        if (now.current.free) return
        finger.current.timer = setTimeout(() => {
          finger.current.doing = "hold"
          now.current.recorder.begin(now.current.kind, false)
        }, HOLD_FOR)
      },
      onPanResponderMove: (_, { dx, dy }) => {
        if (finger.current.doing !== "hold" || !now.current.held) return
        const slide = slideOf(dx, dy, finger.current.way)
        finger.current.way = slide.way
        x.set(slide.x)
        y.set(slide.y)
        if (slide.asks === null) return
        finger.current.doing = null
        if (slide.asks === "free") now.current.recorder.setFree()
        else now.current.recorder.cancel()
      },
      onPanResponderRelease: () => {
        const doing = letGo()
        if (doing === "hold" || (doing === "tap" && now.current.free)) now.current.recorder.send()
        else if (doing === "tap") now.current.change()
      },
      // Something else took the finger, like a call. What was said stays.
      onPanResponderTerminate: () => {
        if (letGo() === "hold") now.current.recorder.setFree()
      },
    })
  }, [x, y])

  const off = disabled
  const ink = off ? colors.ink : colors.white
  return (
    <View>
      {held && <SlideUp y={y} />}
      {recording !== null && !off && (
        <Pulse
          level={recording.kind === "voice" ? loudNow(recording.levels) : null}
          runs={recording.after === null}
          x={x}
          y={y}
          size={size}
        />
      )}
      <Animated.View
        accessible
        accessibilityRole="button"
        accessibilityLabel={free ? texts.chat.send : texts.clips.record[kind]}
        accessibilityState={{ disabled: off }}
        accessibilityActions={
          free
            ? [{ name: "activate" }]
            : [{ name: "activate" }, { name: "change", label: texts.clips.changeTo[other] }]
        }
        onAccessibilityAction={({ nativeEvent }) => {
          if (off) return
          if (nativeEvent.actionName === "change") change()
          else if (free) recorder.send()
          else recorder.begin(kind, true)
        }}
        style={[round, { backgroundColor: off ? OFF : colors.pine }, placed]}
        {...pan.panHandlers}
      >
        <Appear
          key={free ? "send" : kind}
          still={!used}
          scale={0.6}
          style={{ pointerEvents: "none" }}
        >
          {free ? (
            <SendArrow color={ink} />
          ) : kind === "voice" ? (
            <Microphone color={ink} />
          ) : (
            <VideoCamera color={ink} />
          )}
        </Appear>
      </Animated.View>
    </View>
  )
}

/** Shows where the finger can go to be free. It lights up when the button is almost there. */
function SlideUp({ y }: { y: SharedValue<number> }) {
  const lit = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(y.get(), [-50, -36], [colors.butter, colors.mint]),
  }))
  return (
    <Appear
      y={16}
      style={{ position: "absolute", right: 1, bottom: 108, width: 46, pointerEvents: "none" }}
    >
      <Animated.View style={[{ paddingVertical: 12, alignItems: "center", borderRadius: 23 }, lit]}>
        <Lock />
      </Animated.View>
    </Appear>
  )
}
