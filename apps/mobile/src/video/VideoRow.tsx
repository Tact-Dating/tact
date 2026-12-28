import type { Video } from "@tact/api"
import { useVideoPlayer, VideoView } from "expo-video"
import { useState } from "react"
import { Pressable, StyleSheet, View } from "react-native"
import Animated from "react-native-reanimated"
import { GENTLY } from "../profile/CheckedPhoto.tsx"
import { SERVER_URL } from "../server.ts"
import { useTexts } from "../texts/useTexts.ts"
import { EdgeLine } from "../ui/EdgeLine.tsx"
import { Camera, Forward } from "../ui/icons.tsx"
import { OverBlur } from "../ui/OverBlur.tsx"
import { Paper } from "../ui/Paper.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"

/** The own video under the photos, or the offer to film one. */
export function VideoRow({
  video,
  disabled,
  onPress,
}: {
  video: Video | null
  disabled: boolean
  onPress: () => void
}) {
  const texts = useTexts()
  const about =
    video === null
      ? texts.video.offer
      : video.state === "shown"
        ? texts.video.seconds(video.seconds)
        : texts.photos[video.state]
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({ marginTop: 18, opacity: pressed || disabled ? 0.6 : 1 })}
    >
      <Paper
        surface="paper"
        seed={6}
        tilt={0.5}
        style={{
          minHeight: 76,
          flexDirection: "row",
          alignItems: "center",
          gap: 14,
          paddingVertical: 12,
          paddingHorizontal: 18,
        }}
      >
        {video === null ? <Camera /> : <Still key={video.id} video={video} />}
        <View style={{ flex: 1 }}>
          <Text look="heading">{video === null ? texts.video.add : texts.video.yours}</Text>
          <Text
            color={video?.state === "refused" ? "danger" : "text"}
            style={{ fontSize: 15, lineHeight: 20, marginTop: 2 }}
          >
            {about}
          </Text>
        </View>
        {video !== null && <Forward />}
      </Paper>
    </Pressable>
  )
}

/** Its first picture. */
function Still({ video }: { video: Video }) {
  const [seen, setSeen] = useState(false)
  const player = useVideoPlayer(`${SERVER_URL}${video.path}`, (player) => {
    player.muted = true
  })
  return (
    <View style={{ width: 52, height: 52, overflow: "hidden" }}>
      <Animated.View
        style={[StyleSheet.absoluteFill, GENTLY, { opacity: video.state === "shown" ? 1 : 0.4 }]}
      >
        <OverBlur blur={video.blur} seen={seen}>
          <VideoView
            player={player}
            nativeControls={false}
            contentFit="cover"
            playsInline
            onFirstFrameRender={() => setSeen(true)}
            style={StyleSheet.absoluteFill}
          />
        </OverBlur>
      </Animated.View>
      {video.state === "checking" && <EdgeLine radius={0} color={colors.pine} />}
    </View>
  )
}
