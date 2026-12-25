import { captionAt, type Video } from "@tact/api"
import { useEvent, useEventListener } from "expo"
import { useVideoPlayer, VideoView } from "expo-video"
import { type RefObject, useEffect, useState } from "react"
import { Pressable, StyleSheet, View } from "react-native"
import { SERVER_URL } from "../server.ts"
import { useTexts } from "../texts/useTexts.ts"
import { BlurView } from "../ui/BlurView.tsx"
import { PictureButton } from "../ui/icons.tsx"
import { LoadingLine } from "../ui/LoadingLine.tsx"
import { Paper } from "../ui/Paper.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"

/** Plays again and again while it is in front, without sound until someone wants it. */
export function PersonVideo({
  video,
  onPress,
  buttons,
  second,
}: {
  video: Video
  onPress: () => void
  /** The two round ones stand below. */
  buttons: boolean
  /** Holds how far it has played. */
  second: RefObject<number>
}) {
  const texts = useTexts()
  const [muted, setMuted] = useState(true)
  const [done, setDone] = useState(0)
  const [caption, setCaption] = useState<string | null>(null)
  const [seen, setSeen] = useState(false)
  const player = useVideoPlayer(`${SERVER_URL}${video.path}`, (player) => {
    player.loop = true
    player.muted = true
    // The music of the person who looks goes on.
    player.audioMixingMode = "mixWithOthers"
    player.timeUpdateEventInterval = 0.1
  })
  useEffect(() => player.play(), [player])
  const { status } = useEvent(player, "statusChange", { status: player.status })
  // Also when it stops halfway, because the next part is not there yet.
  const waits = !seen || status === "loading"
  useEffect(() => {
    player.muted = muted
    player.audioMixingMode = muted ? "mixWithOthers" : "auto"
  }, [player, muted])
  useEventListener(player, "timeUpdate", ({ currentTime }) => {
    second.current = currentTime
    setDone(Math.min(1, currentTime / Math.max(1, player.duration)))
    setCaption(captionAt(video.captions, currentTime))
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
      <BlurView blur={video.blur} gone={seen} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={texts.feed.video}
        onPress={onPress}
        style={StyleSheet.absoluteFill}
      />
      <View
        style={{
          position: "absolute",
          left: 16,
          right: 16,
          bottom: buttons ? 102 : 32,
          pointerEvents: "box-none",
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "flex-end",
            gap: 10,
            pointerEvents: "box-none",
          }}
        >
          <View style={{ flex: 1, pointerEvents: "none" }}>
            <Paper
              surface="paper"
              seed={19}
              tilt={-0.5}
              style={{ paddingVertical: 12, paddingHorizontal: 18 }}
            >
              <Text look="label" style={{ fontSize: 14, lineHeight: 19 }}>
                {texts.video.topics[video.topic]}
              </Text>
              {/* Screen readers skip them, because they come and go too fast. */}
              {caption !== null && (
                <Text
                  look="lead"
                  aria-hidden
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                >
                  {caption}
                </Text>
              )}
            </Paper>
          </View>
          <PictureButton
            light
            icon={muted ? "soundOff" : "soundOn"}
            label={muted ? texts.feed.soundOn : texts.feed.soundOff}
            onPress={() => setMuted(!muted)}
          />
        </View>
        <View
          style={{
            height: 3,
            marginTop: 12,
            borderRadius: 2,
            overflow: "hidden",
            backgroundColor: "rgba(255,255,255,0.35)",
            pointerEvents: "none",
          }}
        >
          {waits ? (
            <LoadingLine />
          ) : (
            <View style={{ width: `${done * 100}%`, height: 3, backgroundColor: colors.butter }} />
          )}
        </View>
      </View>
    </>
  )
}
