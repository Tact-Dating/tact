import { useState } from "react"
import { StyleSheet, useWindowDimensions, View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { PictureButton } from "../ui/icons.tsx"
import { Glow, LightButton, useBrightScreen, useLit } from "../ui/light.tsx"
import { colors, litColors } from "../ui/theme.ts"
import { clipSources } from "./ClipSource.tsx"
import { Ring } from "./Ring.tsx"
import { longest } from "./recording.ts"
import type { RecorderState, Recording } from "./useRecorder.ts"

/** What the camera sees while a round video is filmed. It lies over the messages. */
export function CircleWindow({
  recording,
  source,
  below,
}: {
  recording: Recording
  source: RecorderState["source"]
  /** How much of it lies behind the recording bar, in points. */
  below: number
}) {
  const texts = useTexts()
  const { width, height } = useWindowDimensions()
  const [facing, setFacing] = useState<"front" | "back">("front")
  const [light, setLight] = useState(false)
  // Once it is filmed, nobody needs the light any more.
  const shines = light && recording.after === null
  // The screen lights up a face. What is behind the phone needs the lamp there.
  const glows = shines && facing === "front"
  useBrightScreen(glows)
  const lit = useLit(glows)
  const Source = clipSources.circle
  const size = Math.min(312, width - 48, height * 0.42)
  return (
    <View
      style={[
        StyleSheet.absoluteFill,
        {
          alignItems: "center",
          justifyContent: "center",
          gap: 22,
          paddingBottom: below,
          backgroundColor: colors.shade,
        },
      ]}
    >
      <Glow on={glows} />
      <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
        <View
          style={{
            width: size - 20,
            height: size - 20,
            borderRadius: size / 2,
            overflow: "hidden",
            backgroundColor: colors.pine,
          }}
        >
          {Source && recording.clip === null && (
            <Source
              stop={recording.after !== null}
              facing={facing}
              lamp={shines && facing === "back"}
              {...source}
            />
          )}
        </View>
        <Ring
          size={size}
          done={recording.seconds / longest("circle")}
          color={lit ? litColors.text : colors.butter}
        />
      </View>
      {recording.after === null && (
        <View style={{ flexDirection: "row", gap: 12 }}>
          <PictureButton
            light
            icon="turn"
            label={texts.chatPhoto.turn}
            onPress={() => setFacing(facing === "front" ? "back" : "front")}
          />
          <LightButton on={light} onPress={() => setLight(!light)} />
        </View>
      )}
    </View>
  )
}
