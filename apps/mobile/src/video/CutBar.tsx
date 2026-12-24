import { Image } from "expo-image"
import type { VideoPlayer, VideoThumbnail } from "expo-video"
import { useEffect, useMemo, useRef, useState } from "react"
import { PanResponder, View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { colors } from "../ui/theme.ts"
import { type Cut, clock, moveCut } from "./cut.ts"

const FRAMES = 8
const HEIGHT = 56
/** How wide an end is to look at. A finger catches it from further away. */
const END = 14

/** The whole film in small pictures. The two ends say which part stays. */
export function CutBar({
  player,
  length,
  cut,
  onChange,
}: {
  player: VideoPlayer
  /** In seconds. */
  length: number
  cut: Cut
  onChange: (cut: Cut, end: 0 | 1) => void
}) {
  const texts = useTexts()
  const [width, setWidth] = useState(0)
  const [frames, setFrames] = useState<ReadonlyArray<VideoThumbnail>>([])
  useEffect(() => {
    let left = false
    const times = Array.from({ length: FRAMES }, (_, at) => ((at + 0.5) / FRAMES) * length)
    // Without them the bar is plain, which is all a browser can do.
    const load = async () => player.generateThumbnailsAsync(times, { maxWidth: 160 })
    load().then(
      (all) => !left && setFrames(all),
      () => undefined,
    )
    return () => {
      left = true
    }
  }, [player, length])

  // The finger can move on before the screen is drawn again, so it reads the newest.
  const now = useRef({ width, length, cut, onChange, end: 0 as 0 | 1, from: 0 })
  Object.assign(now.current, { width, length, cut, onChange })
  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: ({ nativeEvent }) => {
          const { width, length, cut } = now.current
          const at = (nativeEvent.locationX / Math.max(1, width)) * length
          const end = Math.abs(at - cut[0]) <= Math.abs(at - cut[1]) ? 0 : 1
          now.current.end = end
          now.current.from = cut[end]
        },
        onPanResponderMove: (_, { dx }) => {
          const { width, length, cut, end, from, onChange } = now.current
          onChange(moveCut(cut, end, from + (dx / Math.max(1, width)) * length, length), end)
        },
      }),
    [],
  )

  const percent = (seconds: number) => `${(seconds / length) * 100}%` as const
  const shade = {
    position: "absolute",
    top: 0,
    bottom: 0,
    backgroundColor: colors.shade,
  } as const
  return (
    <View
      onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
      style={{
        height: HEIGHT,
        marginTop: 16,
        borderRadius: 6,
        overflow: "hidden",
        backgroundColor: colors.toCome,
      }}
      {...pan.panHandlers}
    >
      {/* Nothing in here may catch the finger, or its place would be measured from there. */}
      <View style={{ flex: 1, flexDirection: "row", pointerEvents: "none" }}>
        {frames.map((frame) => (
          <Image
            key={frame.requestedTime}
            accessible={false}
            source={frame}
            contentFit="cover"
            style={{ flex: 1 }}
          />
        ))}
        <View style={[shade, { left: 0, width: percent(cut[0]) }]} />
        <View style={[shade, { right: 0, width: percent(length - cut[1]) }]} />
        <View
          style={{
            position: "absolute",
            top: 0,
            bottom: 0,
            left: percent(cut[0]),
            width: percent(cut[1] - cut[0]),
            borderWidth: 3,
            borderColor: colors.butter,
            borderRadius: 6,
          }}
        >
          {([0, 1] as const).map((end) => (
            <View
              key={end}
              accessible
              accessibilityRole="adjustable"
              accessibilityLabel={end === 0 ? texts.video.begins : texts.video.ends}
              accessibilityValue={{ text: clock(cut[end]) }}
              accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
              onAccessibilityAction={({ nativeEvent }) => {
                const by = nativeEvent.actionName === "increment" ? 1 : -1
                onChange(moveCut(cut, end, cut[end] + by, length), end)
              }}
              style={{
                position: "absolute",
                top: 0,
                bottom: 0,
                [end === 0 ? "left" : "right"]: 0,
                width: END - 3,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: colors.butter,
              }}
            >
              <View
                style={{ width: 2, height: 18, borderRadius: 1, backgroundColor: colors.ink }}
              />
            </View>
          ))}
        </View>
      </View>
    </View>
  )
}
