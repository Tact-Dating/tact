import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from "expo-audio"
import { useEffect, useRef, useState } from "react"
import { Pressable, View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { Pause, Play } from "../ui/icons.tsx"
import { On } from "../ui/surface.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"
import { clock } from "../video/cut.ts"
import { Bars } from "./Bars.tsx"
import { bubble, InCorner } from "./Bubble.tsx"
import { ClipWords } from "./ClipWords.tsx"
import { stampRoom } from "./Receipt.tsx"
import type { Mark } from "./thread.ts"

/** A voice message. Only one plays at a time, so the chat knows which. */
export function VoiceBubble({
  uri,
  seconds,
  bars,
  words,
  mine,
  sentAt,
  mark,
  playing,
  onPlay,
}: {
  uri: string
  seconds: number
  bars: string
  words: string | null
  mine: boolean
  /** Null until the server has it. */
  sentAt: number | null
  /** How far an own one got. Null while it is on its way. */
  mark?: Mark | null
  playing: boolean
  onPlay: (play: boolean) => void
}) {
  const texts = useTexts()
  /** In seconds. Kept while it is paused. */
  const [at, setAt] = useState(0)
  const label = mine ? texts.clips.yours.voice : texts.clips.theirs.voice
  return (
    <On surface={mine ? "pine" : "mint"}>
      <View style={[bubble(mine), { width: 270, gap: 8, opacity: sentAt === null ? 0.55 : 1 }]}>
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
              backgroundColor: colors.butter,
              opacity: pressed ? 0.7 : 1,
            })}
          >
            {playing ? <Pause /> : <Play />}
          </Pressable>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: "row", alignItems: "center", height: 24 }}>
              <Bars
                levels={[...bars].map((digit) => Number(digit) / 9)}
                color={mine ? colors.white : colors.pine}
                heard={at > 0 ? at / seconds : 1}
              />
            </View>
            <Text look="small" style={{ fontVariant: ["tabular-nums"] }}>
              {clock(at > 0 ? at : seconds)}
            </Text>
          </View>
        </View>
        {words !== null && <ClipWords words={words} room={stampRoom(mark !== undefined)} />}
        {/* Without words it stands next to the length. */}
        <InCorner
          at={sentAt}
          {...(mark !== undefined && { mark })}
          {...(words === null && { bottom: 14 })}
        />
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
    </On>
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
