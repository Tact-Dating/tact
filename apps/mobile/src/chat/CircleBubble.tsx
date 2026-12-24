import type { ChatClip } from "@tact/api"
import { useEventListener } from "expo"
import { useVideoPlayer, VideoView } from "expo-video"
import { type ReactNode, useEffect, useState } from "react"
import { Pressable, StyleSheet, View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { Eye, SoundOff, SoundOn } from "../ui/icons.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"
import { clock } from "../video/cut.ts"
import { ClipWords } from "./ClipWords.tsx"
import { Ring } from "./Ring.tsx"

const SIZE = 172

/** A round video. It moves without sound, and a tap plays it from the start with sound. */
export function CircleBubble({
  uri,
  seconds,
  state = "shown",
  words,
  mine,
  sent = true,
  visible,
  playing,
  onPlay,
}: {
  uri: string
  seconds: number
  state?: ChatClip["state"]
  words: string | null
  mine: boolean
  sent?: boolean
  /** Nothing is loaded for one that is scrolled away. */
  visible: boolean
  playing: boolean
  onPlay: (play: boolean) => void
}) {
  const texts = useTexts()
  const [revealed, setRevealed] = useState(mine)
  const label = `${mine ? texts.clips.yours.circle : texts.clips.theirs.circle}, ${clock(seconds)}`
  const side = mine ? "flex-end" : "flex-start"

  if (state === "checking") {
    return (
      <Disc side={side}>
        <Text look="small" color={colors.quiet} style={{ padding: 20, textAlign: "center" }}>
          {texts.clips.checking}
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
      >
        <Disc side={side}>
          <Eye />
          <Text look="label">{texts.feed.tapToSee}</Text>
        </Disc>
      </Pressable>
    )
  }
  return (
    <View style={{ gap: 8, opacity: sent ? 1 : 0.55 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${playing ? texts.feed.soundOff : texts.feed.soundOn}`}
        onPress={() => onPlay(!playing)}
        style={{ alignSelf: side }}
      >
        <Disc side={side}>
          {visible && <Film uri={uri} aloud={playing} onEnd={() => onPlay(false)} />}
          <View
            style={{
              position: "absolute",
              bottom: 12,
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              height: 28,
              paddingHorizontal: 10,
              borderRadius: 14,
              backgroundColor: colors.label,
            }}
          >
            {playing ? <SoundOn size={16} /> : <SoundOff size={16} />}
            <Text look="small" style={{ fontSize: 13 }}>
              {clock(seconds)}
            </Text>
          </View>
        </Disc>
      </Pressable>
      {words !== null && (
        <View style={{ alignSelf: side, maxWidth: "78%", paddingHorizontal: 4 }}>
          <ClipWords words={words} color={colors.soft} />
        </View>
      )}
    </View>
  )
}

const Disc = ({ side, children }: { side: "flex-start" | "flex-end"; children: ReactNode }) => (
  <View
    style={{
      alignSelf: side,
      width: SIZE,
      height: SIZE,
      borderRadius: SIZE / 2,
      overflow: "hidden",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      backgroundColor: colors.bubble,
    }}
  >
    {children}
  </View>
)

function Film({ uri, aloud, onEnd }: { uri: string; aloud: boolean; onEnd: () => void }) {
  const [done, setDone] = useState(0)
  const player = useVideoPlayer(uri, (player) => {
    player.loop = true
    player.muted = true
    // The music of the person who looks goes on.
    player.audioMixingMode = "mixWithOthers"
    player.timeUpdateEventInterval = 0.1
    player.play()
  })
  useEffect(() => {
    player.loop = !aloud
    player.muted = !aloud
    player.audioMixingMode = aloud ? "doNotMix" : "mixWithOthers"
    if (aloud) player.currentTime = 0
    setDone(0)
    player.play()
  }, [player, aloud])
  useEventListener(player, "timeUpdate", ({ currentTime }) =>
    setDone(currentTime / Math.max(1, player.duration)),
  )
  useEventListener(player, "playToEnd", () => {
    if (aloud) onEnd()
  })
  return (
    <>
      <VideoView
        player={player}
        nativeControls={false}
        contentFit="cover"
        playsInline
        style={StyleSheet.absoluteFill}
      />
      {aloud && <Ring size={SIZE} done={done} />}
    </>
  )
}
