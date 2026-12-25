import { useEvent, useEventListener } from "expo"
import { useVideoPlayer, VideoView } from "expo-video"
import { useEffect, useState } from "react"
import { Pressable, StyleSheet, View } from "react-native"
import { useNeedsInternet } from "../offline/Notes.tsx"
import { useTexts } from "../texts/useTexts.ts"
import { LinkButton, MainButton } from "../ui/Button.tsx"
import { EdgeLine } from "../ui/EdgeLine.tsx"
import { Pause, Play } from "../ui/icons.tsx"
import { Problem, Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"
import { CutBar } from "./CutBar.tsx"
import { type Cut, clock, firstCut } from "./cut.ts"
import { VideoFrame } from "./VideoFrame.tsx"

/** Shows what was filmed, again and again, and lets people cut off both ends. */
export function CutScreen({
  film,
  waiting,
  sent,
  problem,
  onUse,
  onAgain,
  onClose,
}: {
  film: string
  waiting: boolean
  /** How much of the video is sent while it waits, from 0 to 1. Null while it is cut. */
  sent: number | null
  problem: string | null
  onUse: (cut: Cut) => void
  onAgain: () => void
  onClose: () => void
}) {
  const texts = useTexts()
  const player = useVideoPlayer(film, (player) => {
    player.timeUpdateEventInterval = 0.1
  })
  const [length, setLength] = useState(0)
  const [cut, setCut] = useState<Cut | null>(null)
  const { isPlaying } = useEvent(player, "playingChange", { isPlaying: player.playing })
  const { status } = useEvent(player, "statusChange", { status: player.status })

  useEffect(() => {
    if (status !== "readyToPlay" || length > 0 || !(player.duration > 0)) return
    setLength(player.duration)
    setCut(firstCut(player.duration))
    player.play()
  }, [player, status, length])
  useEventListener(player, "timeUpdate", ({ currentTime }) => {
    if (cut === null || !player.playing) return
    if (currentTime >= cut[1] - 0.05 || currentTime < cut[0] - 0.3) player.currentTime = cut[0]
  })
  useEventListener(player, "playToEnd", () => {
    if (cut === null) return
    player.currentTime = cut[0]
    player.play()
  })

  const change = (next: Cut, end: 0 | 1) => {
    setCut(next)
    player.pause()
    // The picture at the end that moves, a moment before it is over.
    player.currentTime = end === 0 ? next[0] : Math.max(next[0], next[1] - 0.1)
  }
  const toggle = () => {
    if (isPlaying) return player.pause()
    if (cut !== null) player.currentTime = cut[0]
    player.play()
  }
  const broken = status === "error"
  const { blocked, note: needs } = useNeedsInternet()

  return (
    <>
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: 12 }}>
        <Text look="step" accessibilityRole="header" style={{ flex: 1 }}>
          {texts.video.cut}
        </Text>
        {cut !== null && (
          <Text look="label" style={{ fontVariant: ["tabular-nums"] }}>
            {clock(cut[1] - cut[0])}
          </Text>
        )}
      </View>
      <VideoFrame>
        <VideoView
          player={player}
          nativeControls={false}
          contentFit="cover"
          playsInline
          style={StyleSheet.absoluteFill}
        />
        {waiting ? (
          <EdgeLine radius={0} thickness={5} color={colors.butter} done={sent ?? undefined} />
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={isPlaying ? texts.video.pause : texts.video.play}
            onPress={toggle}
            style={({ pressed }) => ({
              position: "absolute",
              right: 14,
              bottom: 14,
              width: 52,
              height: 52,
              borderRadius: 26,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: colors.butter,
              opacity: pressed ? 0.6 : 1,
            })}
          >
            {isPlaying ? <Pause /> : <Play />}
          </Pressable>
        )}
      </VideoFrame>
      {cut !== null && (
        <View style={waiting && { opacity: 0.45, pointerEvents: "none" }}>
          <CutBar player={player} length={length} cut={cut} onChange={change} />
        </View>
      )}
      <Text
        look="small"
        color="soft"
        style={{ marginTop: 10, marginBottom: 16, textAlign: "center" }}
      >
        {texts.video.drag}
      </Text>
      {needs && <View style={{ marginBottom: 14 }}>{needs}</View>}
      <Problem text={problem ?? (broken ? texts.video.problems.unreadable : null)} />
      <View style={{ gap: 8 }}>
        <MainButton
          label={texts.video.use}
          disabled={cut === null || broken || blocked}
          waiting={waiting && (sent === null ? texts.loading.cutting : texts.loading.video)}
          onPress={() => {
            player.pause()
            if (cut !== null) onUse(cut)
          }}
        />
        <View style={{ flexDirection: "row", justifyContent: "center", gap: 34 }}>
          <LinkButton label={texts.video.again} disabled={waiting} onPress={onAgain} />
          <LinkButton label={texts.video.cancel} disabled={waiting} onPress={onClose} />
        </View>
      </View>
    </>
  )
}
