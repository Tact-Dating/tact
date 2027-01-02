import type { Video } from "@tact/api"
import { useVideoPlayer, VideoView } from "expo-video"
import { useState } from "react"
import { StyleSheet, View } from "react-native"
import Animated from "react-native-reanimated"
import { GENTLY } from "../profile/CheckedPhoto.tsx"
import { SERVER_URL } from "../server.ts"
import { useTexts } from "../texts/useTexts.ts"
import { EdgeLine } from "../ui/EdgeLine.tsx"
import { Camera } from "../ui/icons.tsx"
import { OverBlur } from "../ui/OverBlur.tsx"
import { PaperRow } from "../ui/PaperRow.tsx"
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
    <PaperRow
      drawing={video === null ? <Camera /> : <Still key={video.id} video={video} />}
      title={video === null ? texts.video.add : texts.video.yours}
      text={about}
      textColor={video?.state === "refused" ? "danger" : "text"}
      seed={6}
      tilt={0.5}
      disabled={disabled}
      arrow={video !== null}
      onPress={onPress}
    />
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
