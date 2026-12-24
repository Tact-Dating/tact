import { VIDEO_SECONDS, VideoTopic } from "@tact/api"
import { isRunningInExpoGo } from "expo"
import { type ComponentType, useCallback, useEffect, useState } from "react"
import { Linking, Platform, View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { Choice, LinkButton, MainButton, SecondButton } from "../ui/Button.tsx"
import { LightButton } from "../ui/light.tsx"
import { Text } from "../ui/Text.tsx"
import { colors, litColors } from "../ui/theme.ts"
import { useOnReturn } from "../useOnReturn.ts"
import { clock } from "./cut.ts"
import type { FilmSourceProps, FilmTrouble } from "./FilmCamera.tsx"
import { VideoFrame } from "./VideoFrame.tsx"

// Browsers and Expo Go don't have the camera part. Loading it there would crash.
const Source: ComponentType<FilmSourceProps> | null =
  Platform.OS !== "web" && !isRunningInExpoGo()
    ? require("./FilmCamera.tsx").FilmCamera
    : __DEV__
      ? require("../dev/TestFilm.tsx").TestFilm
      : null

/** Films someone for up to a minute. */
export function Film({
  topic,
  onTopic,
  light,
  onLight,
  onFilmed,
  onClose,
}: {
  topic: VideoTopic
  onTopic: (topic: VideoTopic) => void
  /** The screen is white and bright, for a dark room. */
  light: boolean
  onLight: (on: boolean) => void
  onFilmed: (uri: string) => void
  onClose: () => void
}) {
  const texts = useTexts()
  const [startedAt, setStartedAt] = useState<number | null>(null)
  const [seconds, setSeconds] = useState(0)
  const [trouble, setTrouble] = useState<FilmTrouble | null>(null)
  const [tooShort, setTooShort] = useState(false)
  const filming = startedAt !== null
  const ink = light ? litColors.text : "text"
  const LargeButton = light ? SecondButton : MainButton
  const dark = light && { backgroundColor: litColors.text }

  useEffect(() => {
    if (startedAt === null) return
    const timer = setInterval(() => {
      const passed = (Date.now() - startedAt) / 1000
      setSeconds(Math.min(VIDEO_SECONDS.filmed, passed))
      // The camera stops on its own, too. Whichever is first.
      if (passed >= VIDEO_SECONDS.filmed) setStartedAt(null)
    }, 250)
    return () => clearInterval(timer)
  }, [startedAt])

  const filmed = useCallback(
    (uri: string) => {
      setStartedAt(null)
      onFilmed(uri)
    },
    [onFilmed],
  )
  const onTroubleNow = useCallback((now: FilmTrouble | null) => {
    setTrouble(now)
    if (now !== null) setStartedAt(null)
  }, [])
  // Phones end a film when someone leaves the app.
  useOnReturn(useCallback(() => setStartedAt(null), []))

  const start = () => {
    setSeconds(0)
    setTooShort(false)
    setStartedAt(Date.now())
  }
  const stop = () => {
    if (startedAt === null) return
    // Stopping now would leave nothing to cut, so it goes on until there is enough.
    if (Date.now() - startedAt < (VIDEO_SECONDS.min + 0.5) * 1000) return setTooShort(true)
    setStartedAt(null)
  }
  const tip =
    trouble !== null
      ? texts.video[trouble]
      : tooShort && filming && seconds < VIDEO_SECONDS.min + 0.5
        ? texts.video.goOn
        : filming
          ? texts.video.filming
          : texts.video.tip

  return (
    <>
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: 12 }}>
        <Text look="step" accessibilityRole="header" color={ink} style={{ flex: 1 }}>
          {texts.video.film}
        </Text>
        <Text look="label" color={ink} style={{ fontVariant: ["tabular-nums"] }}>
          {`${clock(seconds)} / ${clock(VIDEO_SECONDS.filmed)}`}
        </Text>
      </View>
      {/* In the light, nothing dark that isn't needed. */}
      {!(light && filming) && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 16 }}>
          {VideoTopic.literals.map((each) => (
            <Choice
              key={each}
              label={texts.video.topics[each]}
              one
              picked={each === topic}
              onPress={() => onTopic(each)}
            />
          ))}
        </View>
      )}
      <VideoFrame lit={light}>
        {Source && <Source filming={filming} onFilmed={filmed} onTrouble={onTroubleNow} />}
        <View style={{ position: "absolute", top: 12, right: 12 }}>
          <LightButton on={light} onPress={() => onLight(!light)} />
        </View>
        <View
          accessibilityLiveRegion="polite"
          style={{
            position: "absolute",
            left: 14,
            right: 14,
            bottom: 14,
            paddingVertical: 12,
            paddingHorizontal: 16,
            borderRadius: 16,
            backgroundColor: colors.label,
          }}
        >
          <Text look="small" color={colors.white} style={{ textAlign: "center" }}>
            {tip}
          </Text>
        </View>
      </VideoFrame>
      <View style={{ gap: 4, marginTop: 18 }}>
        {trouble === "notAllowed" ? (
          <LargeButton
            style={dark}
            label={texts.face.openSettings}
            onPress={() => void Linking.openSettings()}
          />
        ) : filming ? (
          <LargeButton
            style={dark}
            label={texts.video.stop}
            icon={
              <View
                style={{
                  width: 14,
                  height: 14,
                  borderRadius: 3,
                  backgroundColor: light ? colors.peach : colors.brick,
                }}
              />
            }
            onPress={stop}
          />
        ) : (
          <LargeButton style={dark} label={texts.video.start} onPress={start} />
        )}
        <LinkButton
          color={ink}
          label={texts.video.cancel}
          onPress={onClose}
          style={{ alignSelf: "center" }}
        />
      </View>
    </>
  )
}
