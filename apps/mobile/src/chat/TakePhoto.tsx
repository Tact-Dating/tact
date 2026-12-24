import { isRunningInExpoGo } from "expo"
import { StatusBar } from "expo-status-bar"
import { type ComponentType, useCallback, useRef, useState } from "react"
import { Image, Linking, Modal, Platform, Pressable, StyleSheet, View } from "react-native"
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context"
import { useTexts } from "../texts/useTexts.ts"
import { LinkButton, MainButton } from "../ui/Button.tsx"
import { PictureButton } from "../ui/icons.tsx"
import { Frame, Hills, TornEdge } from "../ui/Paper.tsx"
import { On } from "../ui/surface.tsx"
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
          light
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
            borderColor: colors.paper,
            alignSelf: "center",
            alignItems: "center",
            justifyContent: "center",
            opacity: pressed || waiting || trouble !== null ? 0.6 : 1,
          })}
        >
          <View
            style={{ width: 62, height: 62, borderRadius: 31, backgroundColor: colors.paper }}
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
      framed={photo.width / photo.height}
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
  framed,
  onClose,
  children,
}: {
  title: string
  picture: React.ReactNode
  corner?: React.ReactNode
  /** Its shape, to put it on torn paper once it is taken. */
  framed?: number
  onClose: () => void
  children: React.ReactNode
}) {
  const texts = useTexts()
  const insets = useSafeAreaInsets()
  const buttons = (
    <View
      style={{
        position: "absolute",
        top: insets.top + 8,
        left: 16,
        right: 16,
        flexDirection: "row",
        justifyContent: "space-between",
      }}
    >
      <PictureButton light icon="close" label={texts.chatPhoto.close} onPress={onClose} />
      {corner}
    </View>
  )
  return (
    <On surface="pine">
      <StatusBar style="light" />
      <View accessibilityLabel={title} style={{ flex: 1, backgroundColor: colors.pine }}>
        <Hills />
        {framed !== undefined ? (
          <View
            style={{
              flex: 1,
              paddingTop: insets.top + 76,
              paddingHorizontal: 26,
              justifyContent: "center",
            }}
          >
            <Frame
              seed={5}
              tilt={-1.5}
              border={10}
              style={{
                aspectRatio: framed,
                maxWidth: "100%",
                maxHeight: "100%",
                alignSelf: "center",
              }}
            >
              {picture}
            </Frame>
          </View>
        ) : (
          <View style={{ flex: 1, overflow: "hidden" }}>{picture}</View>
        )}
        <View
          style={{
            minHeight: 148,
            justifyContent: "center",
            gap: 4,
            paddingTop: 24,
            paddingHorizontal: 24,
            paddingBottom: Math.max(insets.bottom, 12) + 8,
          }}
        >
          {/* The paper goes over the lower edge of what the camera sees. */}
          {framed === undefined && (
            <View
              style={{
                position: "absolute",
                inset: 0,
                backgroundColor: colors.pine,
                pointerEvents: "none",
              }}
            >
              <TornEdge style={{ top: -11 }} />
            </View>
          )}
          {children}
        </View>
        {buttons}
      </View>
    </On>
  )
}
