import { isRunningInExpoGo } from "expo"
import { type ComponentType, useCallback, useRef, useState } from "react"
import { Image, Linking, Modal, Platform, Pressable, StyleSheet, View } from "react-native"
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context"
import Svg, { Path } from "react-native-svg"
import { useTexts } from "../texts/useTexts.ts"
import { BottomLink, MainButton } from "../ui/Button.tsx"
import { Clock } from "../ui/Clock.tsx"
import { CloseCorner, CornerPlace, PictureButton } from "../ui/icons.tsx"
import { Glow, LightButton, useBrightScreen, useLit } from "../ui/light.tsx"
import { Frame, Hills, TornEdge } from "../ui/Paper.tsx"
import { On } from "../ui/surface.tsx"
import { Problem, Text } from "../ui/Text.tsx"
import { colors, litColors } from "../ui/theme.ts"
import { tornSheet } from "../ui/torn.ts"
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
  // Here, so that another try begins the way the last one was.
  const [camera, setCamera] = useState<CameraSetting>({ facing: "back", light: false })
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
          <Viewfinder camera={camera} onCamera={setCamera} onTaken={setPhoto} onClose={close} />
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

interface CameraSetting {
  readonly facing: "front" | "back"
  readonly light: boolean
}

function Viewfinder({
  camera,
  onCamera,
  onTaken,
  onClose,
}: {
  camera: CameraSetting
  onCamera: (camera: CameraSetting) => void
  onTaken: (photo: LocalPhoto) => void
  onClose: () => void
}) {
  const texts = useTexts()
  const shutter = useRef<Shutter>(null)
  const { facing, light } = camera
  const [trouble, setTrouble] = useState<FilmTrouble | null>(null)
  // The screen lights up a face. What is behind the phone needs the lamp there.
  const glows = light && facing === "front" && trouble === null
  useBrightScreen(glows)
  const lit = useLit(glows)
  const ink = lit ? litColors.text : colors.paper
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
      glows={glows}
      lit={lit}
      corner={
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          {trouble === null && (
            <LightButton on={light} onPress={() => onCamera({ facing, light: !light })} />
          )}
          <PictureButton
            light
            icon="turn"
            label={texts.chatPhoto.turn}
            onPress={() => onCamera({ facing: facing === "back" ? "front" : "back", light })}
          />
        </View>
      }
      picture={
        <>
          {Source && (
            <Source
              ref={shutter}
              facing={facing}
              lamp={light && facing === "back"}
              onTrouble={onTrouble}
            />
          )}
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
            borderColor: ink,
            alignSelf: "center",
            alignItems: "center",
            justifyContent: "center",
            opacity: pressed || waiting || trouble !== null ? 0.6 : 1,
          })}
        >
          <View style={{ width: 62, height: 62, borderRadius: 31, backgroundColor: ink }} />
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
      <BottomLink label={texts.chatPhoto.again} onPress={onAgain} />
    </Layout>
  )
}

function Layout({
  title,
  picture,
  corner,
  framed,
  glows = false,
  lit = false,
  onClose,
  children,
}: {
  title: string
  picture: React.ReactNode
  corner?: React.ReactNode
  /** Its shape, to put it on torn paper once it is taken. */
  framed?: number
  /** The screen is white and bright, to light up a face. */
  glows?: boolean
  /** The words have to be dark already. */
  lit?: boolean
  onClose: () => void
  children: React.ReactNode
}) {
  const texts = useTexts()
  const insets = useSafeAreaInsets()
  const [room, setRoom] = useState({ width: 0, height: 0 })
  const wide = framed === undefined ? 0 : Math.min(room.width, room.height * framed)
  return (
    <On surface={lit ? "white" : "pine"}>
      <Clock color={lit ? "dark" : "light"} />
      <View accessibilityLabel={title} style={{ flex: 1, backgroundColor: colors.pine }}>
        {framed !== undefined && <Hills />}
        {framed !== undefined ? (
          <View
            style={{
              flex: 1,
              paddingTop: insets.top + 76,
              paddingHorizontal: 26,
            }}
          >
            <View
              onLayout={({ nativeEvent: { layout } }) =>
                setRoom({ width: layout.width, height: layout.height })
              }
              style={{ flex: 1, alignItems: "center", justifyContent: "center" }}
            >
              <Frame
                seed={5}
                tilt={-1.5}
                border={10}
                // As large as fits. It has no size of its own.
                style={{ width: wide, height: wide / framed }}
              >
                {picture}
              </Frame>
            </View>
          </View>
        ) : (
          <View style={{ flex: 1, overflow: "hidden" }}>
            {picture}
            <Glow on={glows}>
              <BrightEdge top={insets.top + 76} />
            </Glow>
          </View>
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
              <On surface="pine">
                <TornEdge style={{ top: -11 }} />
              </On>
              <Glow on={glows}>
                {/* The torn edge gets white, too. */}
                <View
                  style={{
                    position: "absolute",
                    inset: 0,
                    top: -12,
                    backgroundColor: litColors.ground,
                  }}
                />
              </Glow>
            </View>
          )}
          {children}
        </View>
        <CloseCorner label={texts.chatPhoto.close} onPress={onClose} />
        <CornerPlace right>{corner}</CornerPlace>
      </View>
    </On>
  )
}

/** White paper around what the camera sees, which doesn't get another size from it. */
const SIDES = 34
const BELOW = 26

function BrightEdge({ top }: { top: number }) {
  const [size, setSize] = useState({ width: 0, height: 0 })
  const { width, height } = size
  const around = `M${-SIDES} ${-top} H${width - SIDES} V${height - top} H${-SIDES} Z`
  const hole = tornSheet(width - 2 * SIDES, height - top - BELOW, 4)
  return (
    <View
      onLayout={({ nativeEvent: { layout } }) =>
        setSize({ width: layout.width, height: layout.height })
      }
      style={StyleSheet.absoluteFill}
    >
      {width > 0 && (
        <Svg width={width} height={height}>
          <Path
            transform={`translate(${SIDES} ${top})`}
            d={`${around} ${hole}`}
            fillRule="evenodd"
            fill={litColors.ground}
          />
        </Svg>
      )}
    </View>
  )
}
