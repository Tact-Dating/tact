import { isRunningInExpoGo } from "expo"
import { type ComponentType, useCallback, useRef, useState } from "react"
import { Image, Linking, Modal, Platform, Pressable, StyleSheet, View } from "react-native"
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context"
import { useTexts } from "../texts/useTexts.ts"
import { LinkButton, MainButton } from "../ui/Button.tsx"
import { PictureButton } from "../ui/icons.tsx"
import { Problem, Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"
import { useAsk } from "../useAsk.ts"
import type { FilmTrouble } from "../video/FilmCamera.tsx"
import { forgetFile } from "../video/sendVideo.ts"
import { prepare } from "./chatPhoto.ts"
import type { PhotoSourceProps, Shutter } from "./PhotoCamera.tsx"
import type { LocalPhoto } from "./thread.ts"

// Browsers and Expo Go don't have the camera part. Loading it there would crash.
const Source: ComponentType<PhotoSourceProps> | null =
  Platform.OS !== "web" && !isRunningInExpoGo()
    ? require("./PhotoCamera.tsx").PhotoCamera
    : __DEV__ && Platform.OS === "web"
      ? require("../dev/TestCamera.tsx").TestCamera
      : null

interface TakePhotoProps {
  readonly onSend: (photo: LocalPhoto) => void
  readonly onClose: () => void
}

/** A photo for the chat, always straight from the camera. There is no way to pick an old one. */
export function TakePhoto(props: TakePhotoProps) {
  const [photo, setPhoto] = useState<LocalPhoto | null>(null)
  const drop = () => {
    if (photo !== null) forgetFile(photo.uri)
    setPhoto(null)
  }
  const close = () => {
    drop()
    props.onClose()
  }
  return (
    <Modal animationType="slide" onRequestClose={close}>
      <SafeAreaProvider>
        {photo === null ? (
          <Viewfinder onTaken={setPhoto} onClose={close} />
        ) : (
          <LookFirst
            photo={photo}
            onSend={() => {
              props.onSend(photo)
              props.onClose()
            }}
            onAgain={drop}
            onClose={close}
          />
        )}
      </SafeAreaProvider>
    </Modal>
  )
}

function Viewfinder({
  onTaken,
  onClose,
}: {
  onTaken: (photo: LocalPhoto) => void
  onClose: () => void
}) {
  const texts = useTexts()
  const shutter = useRef<Shutter>(null)
  const [facing, setFacing] = useState<"front" | "back">("back")
  const [trouble, setTrouble] = useState<FilmTrouble | null>(null)
  const { waiting, problem, ask } = useAsk()
  const onTrouble = useCallback((now: FilmTrouble | null) => setTrouble(now), [])

  const take = () =>
    ask(async () => {
      const file = await shutter.current?.take()
      if (file === undefined) return texts.video.broken
      onTaken(await prepare(file))
      return null
    })
  const wrong = trouble === "notAllowed" ? texts.chatPhoto.notAllowed : texts.video.broken

  return (
    <Layout
      title={texts.chatPhoto.take}
      onClose={onClose}
      corner={
        <PictureButton
          icon="turn"
          label={texts.chatPhoto.turn}
          onPress={() => setFacing(facing === "back" ? "front" : "back")}
        />
      }
      picture={
        <>
          {Source && <Source ref={shutter} facing={facing} onTrouble={onTrouble} />}
          {(trouble !== null || Source === null) && (
            <View style={{ flex: 1, justifyContent: "center", padding: 32 }}>
              <Text accessibilityLiveRegion="polite" style={{ textAlign: "center" }}>
                {wrong}
              </Text>
            </View>
          )}
        </>
      }
    >
      <Problem text={problem} />
      {trouble === "notAllowed" ? (
        <MainButton label={texts.face.openSettings} onPress={() => void Linking.openSettings()} />
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={texts.chatPhoto.take}
          disabled={waiting || trouble !== null}
          onPress={() => void take()}
          style={({ pressed }) => ({
            width: 80,
            height: 80,
            borderRadius: 40,
            borderWidth: 4,
            borderColor: colors.white,
            alignSelf: "center",
            alignItems: "center",
            justifyContent: "center",
            opacity: pressed || waiting || trouble !== null ? 0.6 : 1,
          })}
        >
          <View
            style={{ width: 62, height: 62, borderRadius: 31, backgroundColor: colors.white }}
          />
        </Pressable>
      )}
    </Layout>
  )
}

function LookFirst({
  photo,
  onSend,
  onAgain,
  onClose,
}: {
  photo: LocalPhoto
  onSend: () => void
  onAgain: () => void
  onClose: () => void
}) {
  const texts = useTexts()
  return (
    <Layout
      title={texts.chatPhoto.look}
      onClose={onClose}
      picture={
        <Image
          accessibilityLabel={texts.chatPhoto.yours}
          source={{ uri: photo.uri }}
          // All of it, because this is what the other person gets.
          resizeMode="contain"
          style={StyleSheet.absoluteFill}
        />
      }
    >
      <MainButton label={texts.chat.send} onPress={onSend} />
      <LinkButton label={texts.chatPhoto.again} onPress={onAgain} style={{ alignSelf: "center" }} />
    </Layout>
  )
}

function Layout({
  title,
  picture,
  corner,
  onClose,
  children,
}: {
  title: string
  picture: React.ReactNode
  corner?: React.ReactNode
  onClose: () => void
  children: React.ReactNode
}) {
  const texts = useTexts()
  const insets = useSafeAreaInsets()
  return (
    <View
      accessibilityLabel={title}
      style={{
        flex: 1,
        backgroundColor: colors.ground,
        paddingTop: insets.top + 6,
        paddingBottom: Math.max(insets.bottom, 12),
      }}
    >
      <View
        style={{
          flex: 1,
          marginHorizontal: 12,
          borderRadius: 26,
          overflow: "hidden",
          backgroundColor: colors.field,
        }}
      >
        {picture}
        <View
          style={{
            position: "absolute",
            top: 12,
            left: 12,
            right: 12,
            flexDirection: "row",
            justifyContent: "space-between",
          }}
        >
          <PictureButton icon="close" label={texts.chatPhoto.close} onPress={onClose} />
          {corner}
        </View>
      </View>
      <View style={{ minHeight: 140, justifyContent: "center", gap: 4, padding: 24 }}>
        {children}
      </View>
    </View>
  )
}
