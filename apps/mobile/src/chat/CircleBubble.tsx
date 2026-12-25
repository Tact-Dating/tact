import type { ChatClip } from "@tact/api"
import { useEventListener } from "expo"
import { useVideoPlayer, VideoView } from "expo-video"
import { type ReactNode, type RefObject, useEffect, useRef, useState } from "react"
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
  // An own one goes on from the phone until the one from the server can take its place.
  const [shown, setShown] = useState(uri)
  const [ready, setReady] = useState<string | null>(null)
  const at = useRef(0)
  if (shown !== uri && ((ready === uri && !playing) || !visible)) setShown(uri)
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
          {visible && shown !== uri && (
            <Film key={uri} uri={uri} blur={blur} at={at} behind onReady={() => setReady(uri)} />
          )}
          {visible && (
            <Film
              key={shown}
              uri={shown}
              blur={blur}
              at={at}
              aloud={playing}
              onEnd={() => onPlay(false)}
            />
          )}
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
  at,
  aloud = false,
  behind = false,
  onReady,
  onEnd,
}: {
  uri: string
  blur: string | null
  /** The second that the one in front shows. */
  at: RefObject<number>
  aloud?: boolean
  /** It gets ready behind another one, and starts where that one is. */
  behind?: boolean
  onReady?: () => void
  onEnd?: () => void
}) {
  const [seen, setSeen] = useState(false)
  // Behind another one nobody has to wait for it, and later it must not fade in.
  const [waits] = useState(!behind)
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
    if (aloud) {
      player.currentTime = 0
      setDone(0)
    }
    player.play()
  }, [player, aloud])
  useEventListener(player, "timeUpdate", ({ currentTime }) => {
    setDone(currentTime / Math.max(1, player.duration))
    if (!behind) at.current = currentTime
    // The first pictures after the jump are there.
    else if (seen && currentTime > at.current - 0.5) onReady?.()
  })
  useEventListener(player, "playToEnd", () => {
    if (aloud) onEnd?.()
  })
  return (
    <>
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
      {waits && <BlurView blur={blur} gone={seen} />}
      {waits && !seen && <EdgeLine radius={SIZE / 2} thickness={4} color={colors.butter} />}
      {aloud && <Ring size={SIZE} done={done} color={colors.butter} />}
    </>
  )
}
