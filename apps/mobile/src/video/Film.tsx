import { VIDEO_SECONDS, VideoTopic } from "@tact/api"
import { isRunningInExpoGo } from "expo"
import { type ComponentType, useCallback, useEffect, useRef, useState } from "react"
import { Linking, Platform, View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { Choice, LinkButton, MainButton, SecondButton } from "../ui/Button.tsx"
import { LightButton } from "../ui/light.tsx"
import { Text } from "../ui/Text.tsx"
import { colors, litColors } from "../ui/theme.ts"
import { useOnReturn } from "../useOnReturn.ts"
import { clock } from "./cut.ts"
import type { FilmSourceProps, FilmTrouble } from "./FilmCamera.tsx"
import { forgetFile } from "./sendVideo.ts"
import { VideoFrame } from "./VideoFrame.tsx"

/** The camera needs a moment to begin, so the film is shorter than the clock says. */
const SHORTEST = (VIDEO_SECONDS.min + 0.5) * 1000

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
  /** It ended, and the camera is still writing the file. */
  const [finishing, setFinishing] = useState(false)
  /** The take that is kept. The file of any other one is thrown away. */
  const wanted = useRef<number | null>(null)
  const filming = startedAt !== null
  const ink = light ? litColors.text : "text"
  const LargeButton = light ? SecondButton : MainButton
  const dark = light && { backgroundColor: litColors.text }

  /** It always stops at once. With too little to use, it says so and is ready again. */
  const end = useCallback((take: number) => {
    setStartedAt(null)
    if (Date.now() - take >= SHORTEST) return setFinishing(true)
    wanted.current = null
    setTooShort(true)
    setSeconds(0)
  }, [])
  const stop = useCallback(() => {
    if (startedAt !== null) end(startedAt)
  }, [startedAt, end])

  useEffect(() => {
    if (startedAt === null) return
    const timer = setInterval(() => {
      const passed = (Date.now() - startedAt) / 1000
      setSeconds(Math.min(VIDEO_SECONDS.filmed, passed))
      // The camera stops on its own, too. Whichever is first.
      if (passed >= VIDEO_SECONDS.filmed) end(startedAt)
    }, 250)
    return () => clearInterval(timer)
  }, [startedAt, end])

  const filmed = useCallback(
    (uri: string | null, take: number) => {
      if (take !== wanted.current) {
        if (uri !== null) forgetFile(uri)
        return
      }
      setStartedAt(null)
      setFinishing(false)
      if (uri === null) setTrouble("broken")
      else onFilmed(uri)
    },
    [onFilmed],
  )
  useEffect(
    () => () => {
      wanted.current = null
    },
    [],
  )
  const onTroubleNow = useCallback((now: FilmTrouble | null) => {
    setTrouble(now)
    if (now === null) return
    wanted.current = null
    setStartedAt(null)
    setFinishing(false)
  }, [])
  // Phones end a film when someone leaves the app.
  useOnReturn(stop)

  const start = () => {
    setSeconds(0)
    setTooShort(false)
    setTrouble(null)
    const now = Date.now()
    wanted.current = now
    setStartedAt(now)
  }
  const tip =
    trouble !== null
      ? texts.video[trouble]
      : tooShort
        ? texts.video.tooShort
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
        {Source && <Source take={startedAt} onFilmed={filmed} onTrouble={onTroubleNow} />}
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
          <LargeButton
            style={dark}
            label={texts.video.start}
            disabled={finishing}
            onPress={start}
          />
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
