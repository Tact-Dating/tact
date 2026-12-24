import type { ChatPhoto } from "@tact/api"
import { Image } from "expo-image"
import { type ReactNode, useState } from "react"
import { Modal, Pressable, StyleSheet, View } from "react-native"
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context"
import { useTexts } from "../texts/useTexts.ts"
import { EdgeLine } from "../ui/EdgeLine.tsx"
import { PictureButton } from "../ui/icons.tsx"
import { Frame, Paper } from "../ui/Paper.tsx"
import { PhotoView } from "../ui/PhotoView.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"
import { bubble } from "./Bubble.tsx"
import type { LocalPhoto } from "./thread.ts"

/** Very long or wide photos are cut in the chat. A tap shows all of them. */
const sizeIn = ({ width, height }: { width: number; height: number }) => {
  const shape = Math.min(1.65, Math.max(0.75, width / height))
  return shape > 1 ? { width: 230, height: 230 / shape } : { width: 200, height: 200 / shape }
}

/** So much paper is around the photo. */
const BORDER = 7

/** On a piece of torn paper, like one that someone hands over. */
function Print({
  photo: { width, height, seed },
  mine,
  children,
}: {
  photo: { width: number; height: number; seed: number }
  mine: boolean
  children: ReactNode
}) {
  const size = sizeIn({ width, height })
  return (
    <Frame
      seed={seed}
      tilt={mine ? 1.5 : -1.5}
      border={BORDER}
      style={{
        alignSelf: mine ? "flex-end" : "flex-start",
        width: size.width + 2 * BORDER,
        height: size.height + 2 * BORDER,
        marginVertical: 6,
      }}
    >
      {children}
    </Frame>
  )
}

/** The same edge each time for the same photo. */
const seedOf = (words: string) =>
  [...words].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % 50

/** A photo that the server has. */
export function PhotoBubble({ photo, mine }: { photo: ChatPhoto; mine: boolean }) {
  const texts = useTexts()
  const [open, setOpen] = useState(false)
  const [revealed, setRevealed] = useState(mine)
  const label = mine ? texts.chatPhoto.yours : texts.chatPhoto.theirs

  if (photo.state === "checking") {
    return (
      <View style={bubble(mine)}>
        <Text color={mine ? colors.white : colors.ink}>{texts.chatPhoto.checking}</Text>
      </View>
    )
  }
  const hidden = photo.state === "blurred" && !revealed
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={hidden ? `${label}, ${texts.feed.tapToSee}` : label}
        onPress={() => (hidden ? setRevealed(true) : setOpen(true))}
      >
        <Print photo={{ ...photo, seed: seedOf(photo.path) }} mine={mine}>
          {/* The chat disappears, so the phone must not store a copy. */}
          <PhotoView inMemory photo={photo} hidden={hidden} />
          {hidden && (
            <View
              style={[
                StyleSheet.absoluteFill,
                { alignItems: "center", justifyContent: "center", gap: 6 },
              ]}
            >
              <Paper
                surface="paper"
                seed={11}
                style={{ paddingVertical: 10, paddingHorizontal: 18 }}
              >
                <Text look="label">{texts.feed.tapToSee}</Text>
              </Paper>
            </View>
          )}
        </Print>
      </Pressable>
      {open && <WholePhoto photo={photo} label={label} onClose={() => setOpen(false)} />}
    </>
  )
}

function WholePhoto({
  photo,
  label,
  onClose,
}: {
  photo: ChatPhoto
  label: string
  onClose: () => void
}) {
  return (
    <Modal animationType="fade" onRequestClose={onClose}>
      <SafeAreaProvider>
        <Whole photo={photo} label={label} onClose={onClose} />
      </SafeAreaProvider>
    </Modal>
  )
}

function Whole({ photo, label, onClose }: Parameters<typeof WholePhoto>[0]) {
  const texts = useTexts()
  const insets = useSafeAreaInsets()
  return (
    <View accessibilityLabel={label} style={{ flex: 1, backgroundColor: colors.pine }}>
      <PhotoView inMemory photo={photo} fit="contain" />
      <View style={{ position: "absolute", top: insets.top + 18, left: 24 }}>
        <PictureButton light icon="close" label={texts.chatPhoto.closePhoto} onPress={onClose} />
      </View>
    </View>
  )
}

/** One that is on its way, or didn't get there. */
export function PendingPhoto({
  photo,
  sent,
}: {
  photo: LocalPhoto
  /** How much is sent, from 0 to 1. Null when it stopped. */
  sent: number | null
}) {
  const texts = useTexts()
  return (
    <Print photo={{ ...photo, seed: seedOf(photo.uri) }} mine>
      <Image
        accessibilityLabel={texts.chatPhoto.yours}
        source={{ uri: photo.uri }}
        contentFit="cover"
        cachePolicy="memory"
        style={[StyleSheet.absoluteFill, { opacity: sent === null ? 0.55 : 1 }]}
      />
      {sent !== null && <EdgeLine radius={0} thickness={5} color={colors.butter} done={sent} />}
    </Print>
  )
}
