import type { ChatSummary, Photo } from "@tact/api"
import { useRef } from "react"
import { useWindowDimensions, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { profileAtom } from "../api.ts"
import { inCommonText, nothing } from "../profile/shared.ts"
import { useShownName, useTexts } from "../texts/useTexts.ts"
import { BottomLink, MainButton } from "../ui/Button.tsx"
import { CoverScreen } from "../ui/CoverScreen.tsx"
import { Frame } from "../ui/Paper.tsx"
import { PhotoView } from "../ui/PhotoView.tsx"
import { Scene } from "../ui/Scene.tsx"
import { Screen } from "../ui/Screen.tsx"
import { Text } from "../ui/Text.tsx"
import { useLoaded } from "../useLoaded.ts"

/** Two people like each other. Here someone learns the other's name for the first time. */
export function Match({
  chat,
  line,
  onTalk,
  onClose,
}: {
  chat: ChatSummary
  /** How they met, instead of what they have in common. */
  line?: string
  onTalk: () => void
  onClose: () => void
}) {
  const texts = useTexts()
  const shown = useShownName()
  const window = useWindowDimensions()
  const onward = useRef(false)
  const { value: profile } = useLoaded(profileAtom)
  const shared = line ?? inCommonText(profile?.details ?? nothing, chat.about ?? nothing, texts)
  const { top, bottom } = useSafeAreaInsets()
  const size = Math.min(1, (window.height - top - bottom) / 800)
  return (
    <CoverScreen onBack={onClose} onward={onward}>
      <Screen surface="butter" behind={<Scene name="circles" position="top" />}>
        <View>
          <View
            accessible={false}
            style={{
              alignSelf: "center",
              width: 354 * size,
              height: 340 * size,
              marginBottom: 24,
            }}
          >
            <TornPhoto photo={profile?.photos[0]} size={size} seed={4} tilt={-4} />
            <TornPhoto photo={chat.photo} size={size} seed={9} tilt={5} right />
          </View>
          <Text look="huge" accessibilityRole="header" style={{ textAlign: "center" }}>
            {texts.match.title(shown(chat.peer.name))}
          </Text>
          {shared !== null && (
            <Text look="lead" style={{ marginTop: 14, textAlign: "center" }}>
              {shared}
            </Text>
          )}
        </View>
        <View style={{ gap: 8 }}>
          <Text look="lead" style={{ marginBottom: 10, textAlign: "center" }}>
            {texts.match.text}
          </Text>
          <MainButton
            label={texts.match.talk}
            onPress={() => {
              onward.current = true
              onTalk()
            }}
          />
          <BottomLink label={texts.match.browse} onPress={onClose} />
        </View>
      </Screen>
    </CoverScreen>
  )
}

const TornPhoto = ({
  photo,
  size,
  seed,
  tilt,
  right = false,
}: {
  photo: Photo | null | undefined
  /** 1 on a phone like in the design. */
  size: number
  seed: number
  tilt: number
  /** Lies lower and over the other one. */
  right?: boolean
}) => (
  <Frame
    seed={seed}
    tilt={tilt}
    style={{
      position: "absolute",
      width: 188 * size,
      height: 260 * size,
      ...(right ? { right: 0, bottom: 0 } : { left: 0, top: 0 }),
    }}
  >
    {photo ? (
      <PhotoView photo={photo} hidden={photo.state === "blurred"} blurring={20} />
    ) : (
      <Scene name="shore" position="top" />
    )}
  </Frame>
)
