import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from "expo-audio"
import { useEffect, useRef, useState } from "react"
import { Pressable, View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { Pause, Play } from "../ui/icons.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"
import { clock } from "../video/cut.ts"
import { Bars } from "./Bars.tsx"
import { ClipWords } from "./ClipWords.tsx"

/** A voice message. Only one plays at a time, so the chat knows which. */
export function VoiceBubble({
  uri,
  seconds,
  bars,
  words,
  mine,
  sent = true,
  playing,
  onPlay,
}: {
  uri: string
  seconds: number
  bars: string
  words: string | null
  mine: boolean
  sent?: boolean
  playing: boolean
  onPlay: (play: boolean) => void
}) {
  const texts = useTexts()
  /** In seconds. Kept while it is paused. */
  const [at, setAt] = useState(0)
  const label = mine ? texts.clips.yours.voice : texts.clips.theirs.voice
  return (
    <View
      style={{
        alignSelf: mine ? "flex-end" : "flex-start",
        width: 270,
        maxWidth: "78%",
        paddingVertical: 14,
        paddingHorizontal: 16,
        gap: 10,
        borderRadius: 20,
        [mine ? "borderBottomRightRadius" : "borderBottomLeftRadius"]: 6,
        backgroundColor: mine ? colors.burgundy : colors.bubble,
        opacity: sent ? 1 : 0.55,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${label}, ${clock(seconds)}, ${playing ? texts.video.pause : texts.video.play}`}
          onPress={() => onPlay(!playing)}
          style={({ pressed }) => ({
            width: 44,
            height: 44,
            borderRadius: 22,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: colors.white,
            opacity: pressed ? 0.7 : 1,
          })}
        >
          {playing ? <Pause /> : <Play />}
        </Pressable>
        <Bars
          levels={[...bars].map((digit) => Number(digit) / 9)}
          color={mine ? colors.text : colors.gold}
          heard={at > 0 ? at / seconds : 1}
        />
        <Text look="small" style={{ fontVariant: ["tabular-nums"] }}>
          {clock(at > 0 ? at : seconds)}
        </Text>
      </View>
      {words !== null && <ClipWords words={words} />}
      {playing && (
        <Sound
          uri={uri}
          from={at}
          onProgress={setAt}
          onEnd={() => {
            setAt(0)
            onPlay(false)
          }}
        />
      )}
    </View>
  )
}

/** Plays from when it appears until it disappears. */
function Sound({
  uri,
  from,
  onProgress,
  onEnd,
}: {
  uri: string
  from: number
  onProgress: (seconds: number) => void
  onEnd: () => void
}) {
  const player = useAudioPlayer({ uri }, { updateInterval: 100 })
  const { currentTime, didJustFinish, playing, error } = useAudioPlayerStatus(player)
  const latest = useRef({ from, onProgress, onEnd })
  useEffect(() => {
    latest.current = { from, onProgress, onEnd }
  })

  useEffect(() => {
    let left = false
    const start = async () => {
      // Someone who taps on it wants to hear it, also with the phone set to silent.
      await setAudioModeAsync({ playsInSilentMode: true, interruptionMode: "doNotMix" })
      if (left) return
      if (latest.current.from > 0) await player.seekTo(latest.current.from)
      if (!left) player.play()
    }
    start().catch((error: unknown) => {
      console.warn("A voice message didn't play", error)
      if (!left) latest.current.onEnd()
    })
    return () => {
      left = true
    }
  }, [player])

  useEffect(() => {
    if (playing) latest.current.onProgress(currentTime)
  }, [playing, currentTime])
  useEffect(() => {
    if (didJustFinish || error) latest.current.onEnd()
  }, [didJustFinish, error])
  return null
}
