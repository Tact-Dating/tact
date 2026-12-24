import type { ChatClip } from "@tact/api"
import { useEventListener } from "expo"
import { useVideoPlayer, VideoView } from "expo-video"
import { type ReactNode, useEffect, useState } from "react"
import { Pressable, StyleSheet, View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { BlurView } from "../ui/BlurView.tsx"
import { EdgeLine } from "../ui/EdgeLine.tsx"
import { Eye, SoundOff, SoundOn } from "../ui/icons.tsx"
import { On } from "../ui/surface.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"
import { clock } from "../video/cut.ts"
import { Ring } from "./Ring.tsx"

const SIZE = 172

/** A round video. It moves without sound, and a tap plays it from the start with sound. */
export function CircleBubble({
  uri,
  seconds,
  state = "shown",
  mine,
  sent = 1,
  blur,
  visible,
  playing,
  onPlay,
}: {
  uri: string
  seconds: number
  state?: ChatClip["state"]
  mine: boolean
  /** How much of an own one is sent, from 0 to 1. Null when it stopped. */
  sent?: number | null
  /** Shown until its first picture is there. */
  blur: string | null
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
        <Text look="small" color="soft" style={{ padding: 20, textAlign: "center" }}>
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
    <View style={{ gap: 8, opacity: sent === null ? 0.55 : 1 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${playing ? texts.feed.soundOff : texts.feed.soundOn}`}
        onPress={() => onPlay(!playing)}
        style={{ alignSelf: side }}
      >
        <Disc side={side}>
          <BlurView blur={blur} gone={false} />
          {visible && <Film uri={uri} blur={blur} aloud={playing} onEnd={() => onPlay(false)} />}
          {sent !== null && sent < 1 && (
            <EdgeLine radius={SIZE / 2} thickness={4} color={colors.butter} done={sent} />
          )}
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
            <On surface="pine">
              {playing ? <SoundOn size={16} /> : <SoundOff size={16} />}
              <Text look="small" style={{ fontSize: 13 }}>
                {clock(seconds)}
              </Text>
            </On>
          </View>
        </Disc>
      </Pressable>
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
      backgroundColor: colors.mint,
    }}
  >
    {children}
  </View>
)

function Film({
  uri,
  blur,
  aloud,
  onEnd,
}: {
  uri: string
  blur: string | null
  aloud: boolean
  onEnd: () => void
}) {
  const [seen, setSeen] = useState(false)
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
        onFirstFrameRender={() => setSeen(true)}
        style={StyleSheet.absoluteFill}
      />
      <BlurView blur={blur} gone={seen} />
      {!seen && <EdgeLine radius={SIZE / 2} thickness={4} color={colors.butter} />}
      {aloud && <Ring size={SIZE} done={done} color={colors.butter} />}
    </>
  )
}
