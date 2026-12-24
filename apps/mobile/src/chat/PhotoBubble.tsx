import type { ChatPhoto } from "@tact/api"
import { Image } from "expo-image"
import { useState } from "react"
import { Modal, Pressable, StyleSheet, View } from "react-native"
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context"
import { SERVER_URL } from "../server.ts"
import { useTexts } from "../texts/useTexts.ts"
import { Eye, PictureButton } from "../ui/icons.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"
import type { LocalPhoto } from "./thread.ts"

/** Very long or wide photos are cut in the chat. A tap shows all of them. */
const sizeIn = ({ width, height }: { width: number; height: number }) => {
  const shape = Math.min(1.65, Math.max(0.75, width / height))
  return shape > 1 ? { width: 230, height: 230 / shape } : { width: 200, height: 200 / shape }
}

const frame = (mine: boolean) =>
  ({
    alignSelf: mine ? "flex-end" : "flex-start",
    maxWidth: "78%",
    borderRadius: 20,
    overflow: "hidden",
    backgroundColor: colors.bubble,
  }) as const

/** A photo that the server has. */
export function PhotoBubble({ photo, mine }: { photo: ChatPhoto; mine: boolean }) {
  const texts = useTexts()
  const [open, setOpen] = useState(false)
  const [revealed, setRevealed] = useState(mine)
  const label = mine ? texts.chatPhoto.yours : texts.chatPhoto.theirs

  if (photo.state === "checking") {
    return (
      <View style={[frame(mine), { paddingVertical: 11, paddingHorizontal: 16 }]}>
        <Text color={colors.quiet}>{texts.chatPhoto.checking}</Text>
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
        style={[frame(mine), sizeIn(photo)]}
      >
        <Picture path={photo.path} fit="cover" blurred={hidden} />
        {hidden && (
          <View
            style={[
              StyleSheet.absoluteFill,
              { alignItems: "center", justifyContent: "center", gap: 6 },
            ]}
          >
            <Eye />
            <Text look="label">{texts.feed.tapToSee}</Text>
          </View>
        )}
      </Pressable>
      {open && <WholePhoto photo={photo} label={label} onClose={() => setOpen(false)} />}
    </>
  )
}

function Picture({
  path,
  fit,
  blurred = false,
}: {
  path: string
  fit: "cover" | "contain"
  blurred?: boolean
}) {
  return (
    <Image
      accessible={false}
      source={{ uri: `${SERVER_URL}${path}` }}
      contentFit={fit}
      blurRadius={blurred ? 30 : 0}
      // The chat disappears, so the phone must not store a copy.
      cachePolicy="memory"
      style={StyleSheet.absoluteFill}
    />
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
    <View accessibilityLabel={label} style={{ flex: 1, backgroundColor: colors.ground }}>
      <Picture path={photo.path} fit="contain" />
      <View style={{ position: "absolute", top: insets.top + 18, left: 24 }}>
        <PictureButton icon="close" label={texts.chatPhoto.closePhoto} onPress={onClose} />
      </View>
    </View>
  )
}

/** One that is on its way, or didn't get there. */
export function PendingPhoto({ photo }: { photo: LocalPhoto }) {
  const texts = useTexts()
  return (
    <View style={[frame(true), sizeIn(photo), { opacity: 0.55 }]}>
      <Image
        accessibilityLabel={texts.chatPhoto.yours}
        source={{ uri: photo.uri }}
        contentFit="cover"
        cachePolicy="memory"
        style={StyleSheet.absoluteFill}
      />
    </View>
  )
}
