import type { Video } from "@tact/api"
import { useEventListener } from "expo"
import { useVideoPlayer, VideoView } from "expo-video"
import { type ReactNode, useEffect, useState } from "react"
import { Pressable, StyleSheet, View } from "react-native"
import { SERVER_URL } from "../server.ts"
import { useTexts } from "../texts/useTexts.ts"
import { SoundOff, SoundOn } from "../ui/icons.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"
import { CaptionText } from "../video/CaptionText.tsx"
import { captionAt } from "../video/captions.ts"

/** Plays again and again while it is in front, without sound until someone wants it. */
export function PersonVideo({
  video,
  onPress,
  children,
}: {
  video: Video
  onPress: () => void
  /** What stands below the line that shows how far it is. */
  children: ReactNode
}) {
  const texts = useTexts()
  const [muted, setMuted] = useState(true)
  const [done, setDone] = useState(0)
  const [caption, setCaption] = useState<string | null>(null)
  const player = useVideoPlayer(`${SERVER_URL}${video.path}`, (player) => {
    player.loop = true
    player.muted = true
    // The music of the person who looks goes on.
    player.audioMixingMode = "mixWithOthers"
    player.timeUpdateEventInterval = 0.1
  })
  useEffect(() => player.play(), [player])
  useEffect(() => {
    player.muted = muted
    player.audioMixingMode = muted ? "mixWithOthers" : "auto"
  }, [player, muted])
  useEventListener(player, "timeUpdate", ({ currentTime }) => {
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
        style={StyleSheet.absoluteFill}
      />
      {children}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={texts.feed.video}
        onPress={onPress}
        style={StyleSheet.absoluteFill}
      />
      <View
        style={{ position: "absolute", left: 22, right: 22, bottom: 92, pointerEvents: "box-none" }}
      >
        <CaptionText text={caption} />
        <View
          style={{
            flexDirection: "row",
            alignItems: "flex-end",
            justifyContent: "space-between",
            gap: 16,
            pointerEvents: "box-none",
          }}
        >
          <Text look="label" color={colors.gold} style={{ flex: 1, fontSize: 15 }}>
            {texts.video.topics[video.topic]}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={muted ? texts.feed.soundOn : texts.feed.soundOff}
            onPress={() => setMuted(!muted)}
            style={({ pressed }) => ({
              width: 48,
              height: 48,
              borderRadius: 24,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: colors.label,
              opacity: pressed ? 0.6 : 1,
            })}
          >
            {muted ? <SoundOff /> : <SoundOn />}
          </Pressable>
        </View>
        <View
          style={{
            height: 3,
            marginTop: 14,
            borderRadius: 2,
            overflow: "hidden",
            backgroundColor: "rgba(255,248,238,0.3)",
            pointerEvents: "none",
          }}
        >
          <View style={{ width: `${done * 100}%`, height: 3, backgroundColor: colors.text }} />
        </View>
      </View>
    </>
  )
}
