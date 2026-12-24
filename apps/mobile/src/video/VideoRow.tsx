import type { Video } from "@tact/api"
import { useVideoPlayer, VideoView } from "expo-video"
import { useState } from "react"
import { Pressable, View } from "react-native"
import { SERVER_URL } from "../server.ts"
import { useTexts } from "../texts/useTexts.ts"
import { BlurView } from "../ui/BlurView.tsx"
import { Camera } from "../ui/icons.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"

/** The own video under the photos, or the offer to film one. */
export function VideoRow({ video, onPress }: { video: Video | null; onPress: () => void }) {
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
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 16,
        marginTop: 12,
        padding: 8,
        borderRadius: 16,
        backgroundColor: colors.field,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <View
        style={{
          width: 56,
          height: 72,
          borderRadius: 10,
          overflow: "hidden",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: colors.bubble,
        }}
      >
        {video === null ? <Camera /> : <Still key={video.id} video={video} />}
      </View>
      <View style={{ flex: 1 }}>
        <Text look="label">{video === null ? texts.video.film : texts.video.yours}</Text>
        <Text look="small" color={video?.state === "refused" ? colors.rose : colors.quiet}>
          {about}
        </Text>
      </View>
      {video !== null && (
        <Text look="label" style={{ paddingRight: 12 }}>
          {texts.video.change}
        </Text>
      )}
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
    <View style={{ width: 56, height: 72, opacity: video.state === "shown" ? 1 : 0.4 }}>
      <VideoView
        player={player}
        nativeControls={false}
        contentFit="cover"
        playsInline
        onFirstFrameRender={() => setSeen(true)}
        style={{ flex: 1 }}
      />
      <BlurView blur={video.blur} gone={seen} />
    </View>
  )
}
