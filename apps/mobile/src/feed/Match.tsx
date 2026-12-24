import type { ChatSummary, Photo } from "@tact/api"
import { Modal, useWindowDimensions, View } from "react-native"
import { profileAtom } from "../api.ts"
import { inCommonText, nothing } from "../profile/shared.ts"
import { useTexts } from "../texts/useTexts.ts"
import { LinkButton, MainButton } from "../ui/Button.tsx"
import { Frame } from "../ui/Paper.tsx"
import { PhotoView } from "../ui/PhotoView.tsx"
import { Scene } from "../ui/Scene.tsx"
import { Screen } from "../ui/Screen.tsx"
import { Text } from "../ui/Text.tsx"
import { useLoaded } from "../useLoaded.ts"

/** Two people like each other. Here someone learns the other's name for the first time. */
export function Match({
  chat,
  onTalk,
  onClose,
}: {
  chat: ChatSummary
  onTalk: () => void
  onClose: () => void
}) {
  const texts = useTexts()
  const window = useWindowDimensions()
  const { value: profile } = useLoaded(profileAtom)
  const shared = inCommonText(profile?.details ?? nothing, chat.about ?? nothing, texts)
  const size = Math.min(1, window.height / 844)
  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <View accessibilityViewIsModal style={{ flex: 1 }}>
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
              {texts.match.title(chat.peer.name)}
            </Text>
            {shared !== null && (
              <Text look="lead" style={{ marginTop: 14, textAlign: "center" }}>
                {shared}
              </Text>
            )}
          </View>
          <View>
            <Text look="lead" style={{ marginBottom: 18, textAlign: "center" }}>
              {texts.match.text}
            </Text>
            <MainButton label={texts.match.talk} onPress={onTalk} />
            <LinkButton
              label={texts.match.browse}
              onPress={onClose}
              style={{ alignSelf: "center", marginTop: 4 }}
            />
          </View>
        </Screen>
      </View>
    </Modal>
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
