import { type ClipKind, MAX_MESSAGE_LENGTH } from "@tact/api"
import {
  type ComponentRef,
  type ReactNode,
  type RefObject,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import { Linking, PanResponder, Platform, Pressable, TextInput, View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { Close, Lock, Microphone, Plus, SendArrow, VideoCamera } from "../ui/icons.tsx"
import { Text } from "../ui/Text.tsx"
import { colors, fonts } from "../ui/theme.ts"
import { clock } from "../video/cut.ts"
import { Bars } from "./Bars.tsx"
import { clipSources } from "./ClipSource.tsx"
import { pullOf } from "./recording.ts"
import type { RecorderState, Recording } from "./useRecorder.ts"

/** A finger that stays this long on the button records. Shorter is a tap. In milliseconds. */
const HOLD_FOR = 180

const round = {
  width: 48,
  height: 48,
  borderRadius: 24,
  alignItems: "center",
  justifyContent: "center",
} as const

/** While blocked, typing still works and the text stays. */
export function Composer({
  field,
  blocked,
  recorder,
  onSend,
  onAdd,
}: {
  field: RefObject<ComponentRef<typeof TextInput> | null>
  blocked: boolean
  recorder: RecorderState
  onSend: (text: string) => void
  onAdd: () => void
}) {
  const texts = useTexts()
  const [draft, setDraft] = useState("")
  const [kind, setKind] = useState<ClipKind>("voice")
  const text = draft.trim()
  const canSend = text !== "" && !blocked
  const { recording, note } = recorder
  const send = () => {
    if (!canSend) return
    onSend(text)
    setDraft("")
  }
  const VoiceSource = clipSources.voice

  return (
    <View>
      {recording?.kind === "voice" && recording.clip === null && VoiceSource && (
        <VoiceSource stop={recording.after !== null} facing="front" {...recorder.source} />
      )}
      <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8 }}>
        {recording === null ? (
          <>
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
              <Plus color={colors.text} />
            </Pressable>
            <TextInput
              ref={field}
              accessibilityLabel={texts.chat.message}
              placeholder={texts.chat.message}
              placeholderTextColor={colors.quiet}
              selectionColor={colors.gold}
              keyboardAppearance="dark"
              value={draft}
              onChangeText={setDraft}
              maxLength={MAX_MESSAGE_LENGTH}
              // In a browser Enter only sends from a one-line field.
              multiline={Platform.OS !== "web"}
              submitBehavior="submit"
              returnKeyType="send"
              onSubmitEditing={send}
              style={{
                flex: 1,
                minWidth: 0,
                minHeight: 48,
                maxHeight: 140,
                paddingHorizontal: 18,
                paddingVertical: 12,
                borderRadius: 24,
                backgroundColor: colors.bubble,
                fontFamily: fonts.text,
                fontSize: 16,
                color: colors.text,
              }}
            />
          </>
        ) : (
          <RecordingBar recording={recording} onCancel={recorder.cancel} />
        )}
        {draft === "" ? (
          <RecordButton kind={kind} onKind={setKind} disabled={blocked} recorder={recorder} />
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={texts.chat.send}
            disabled={!canSend}
            onPress={send}
            style={({ pressed }) => ({
              ...round,
              backgroundColor: canSend ? colors.white : colors.off,
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <SendArrow color={canSend ? colors.onWhite : colors.onOff} />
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
    <Pressable
      disabled={onPress === undefined}
      accessibilityRole={onPress === undefined ? "text" : "link"}
      onPress={onPress}
      style={{
        position: "absolute",
        left: 48,
        right: 56,
        bottom: 0,
        minHeight: 48,
        justifyContent: "center",
        paddingVertical: 10,
        paddingHorizontal: 18,
        borderRadius: 24,
        backgroundColor: colors.text,
        // Whoever taps on a hint wants to write.
        pointerEvents: onPress === undefined ? "none" : "auto",
      }}
    >
      <Text look="small" color={colors.onWhite} accessibilityLiveRegion="polite">
        {text}
      </Text>
    </Pressable>
  )
}

/** Stands in place of the text field. */
function RecordingBar({ recording, onCancel }: { recording: Recording; onCancel: () => void }) {
  const texts = useTexts()
  const { free, seconds, levels, kind } = recording
  const time = (
    <Text look="label" style={{ fontSize: 15, fontVariant: ["tabular-nums"] }}>
      {clock(seconds)}
    </Text>
  )
  const dot = (
    <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.rose }} />
  )
  return (
    <>
      {free && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={texts.clips.cancel}
          onPress={onCancel}
          style={({ pressed }) => ({
            ...round,
            backgroundColor: colors.bubble,
            opacity: pressed ? 0.6 : 1,
          })}
        >
          <Close />
        </Pressable>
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
          backgroundColor: colors.burgundy,
        }}
      >
        {free ? (
          <>
            {recording.after === null && dot}
            {kind === "voice" ? (
              <Bars levels={levels.slice(-28)} color={colors.text} />
            ) : (
              <View style={{ flex: 1 }} />
            )}
            {time}
          </>
        ) : (
          <>
            {dot}
            {time}
            {kind === "voice" && <Bars levels={levels.slice(-9)} color={colors.text} />}
            <Text
              look="label"
              numberOfLines={1}
              style={{ fontSize: 15, marginLeft: "auto", flexShrink: 0 }}
            >
              {`‹ ${texts.clips.slide}`}
            </Text>
          </>
        )}
      </View>
    </>
  )
}

/**
 * Hold to record and let go to send. Sliding away cancels it or lets the finger go.
 * A tap changes between voice messages and round videos.
 */
function RecordButton({
  kind,
  onKind,
  disabled,
  recorder,
}: {
  kind: ClipKind
  onKind: (kind: ClipKind) => void
  disabled: boolean
  recorder: RecorderState
}) {
  const texts = useTexts()
  const { recording } = recorder
  const free = recording?.free === true
  const held = recording !== null && !free
  const other = kind === "voice" ? "circle" : "voice"
  const change = () => {
    onKind(other)
    recorder.hint()
  }

  // The finger can move on before the screen is drawn again, so it reads the newest.
  const now = useRef({ kind, recorder, change, disabled, free })
  useEffect(() => {
    now.current = { kind, recorder, change, disabled, free }
  })
  const finger = useRef<{ timer?: ReturnType<typeof setTimeout>; doing: "tap" | "hold" | null }>({
    doing: null,
  })
  useEffect(() => () => clearTimeout(finger.current.timer), [])

  const pan = useMemo(() => {
    const letGo = () => {
      clearTimeout(finger.current.timer)
      const { doing } = finger.current
      finger.current.doing = null
      return doing
    }
    return PanResponder.create({
      onStartShouldSetPanResponder: () => !now.current.disabled || now.current.free,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        finger.current.doing = "tap"
        if (now.current.free) return
        finger.current.timer = setTimeout(() => {
          finger.current.doing = "hold"
          now.current.recorder.begin(now.current.kind, false)
        }, HOLD_FOR)
      },
      onPanResponderMove: (_, { dx, dy }) => {
        if (finger.current.doing !== "hold") return
        const pull = pullOf(dx, dy)
        if (pull === null) return
        finger.current.doing = null
        if (pull === "free") now.current.recorder.setFree()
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
  }, [])

  const off = disabled && !free
  const ink = off ? colors.onOff : held ? colors.burgundy : colors.onWhite
  return (
    <View>
      {held && <SlideUp />}
      <View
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
        style={{
          ...round,
          backgroundColor: off ? colors.off : colors.white,
          transform: [{ scale: held ? 1.25 : 1 }],
        }}
        {...pan.panHandlers}
      >
        <View style={{ pointerEvents: "none" }}>
          {free ? (
            <SendArrow color={ink} />
          ) : kind === "voice" ? (
            <Microphone color={ink} />
          ) : (
            <VideoCamera color={ink} />
          )}
        </View>
      </View>
    </View>
  )
}

/** Shows where the finger can go to be free. */
const SlideUp = (): ReactNode => (
  <View
    style={{
      position: "absolute",
      right: 1,
      bottom: 66,
      width: 46,
      paddingVertical: 12,
      gap: 10,
      alignItems: "center",
      borderRadius: 23,
      backgroundColor: colors.bubble,
      pointerEvents: "none",
    }}
  >
    <Lock />
  </View>
)
