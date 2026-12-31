import type { ChatPhoto, MessageId } from "@tact/api"
import { type ReactNode, useState } from "react"
import { Modal, Pressable, StyleSheet, View } from "react-native"
import Animated from "react-native-reanimated"
import { SafeAreaProvider } from "react-native-safe-area-context"
import { useTexts } from "../texts/useTexts.ts"
import { Appear } from "../ui/Appear.tsx"
import { EdgeLine } from "../ui/EdgeLine.tsx"
import { CloseCorner } from "../ui/icons.tsx"
import { Frame, Paper } from "../ui/Paper.tsx"
import { PhotoView } from "../ui/PhotoView.tsx"
import { On } from "../ui/surface.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"
import { useReducedMotion } from "../ui/useReducedMotion.ts"
import { Bubble } from "./Bubble.tsx"
import { Stamp } from "./Receipt.tsx"
import type { LocalPhoto, Mark } from "./thread.ts"

/** So nothing about a photo changes from one moment to the next. */
const GENTLY = { transitionProperty: "opacity", transitionDuration: 280 } as const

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

/** A photo in a chat. It is the same view before and after sending, so nothing flashes. */
export function PhotoBubble({
  id,
  photo,
  file,
  sent = 1,
  sentAt,
  mark = null,
  mine,
}: {
  id: MessageId
  /** Null until the server has it. */
  photo: ChatPhoto | null
  /** The one on this phone, until the server has it. */
  file: LocalPhoto | null
  /** How much of an own one is sent, from 0 to 1. Null when it stopped. */
  sent?: number | null
  /** When it was sent. Null until the server has it. */
  sentAt: number | null
  /** How far an own one got. */
  mark?: Mark | null
  mine: boolean
}) {
  const texts = useTexts()
  const [open, setOpen] = useState(false)
  const [revealed, setRevealed] = useState(mine)
  // The file is deleted soon after sending, but what is on the screen stays.
  const [local] = useState(file?.uri)
  const about = mine ? texts.chatPhoto.yours : texts.chatPhoto.theirs
  const label = mark === null ? about : `${about}, ${texts.receipts[mark]}`

  const size = photo ?? file
  if (size === null) return null
  if (photo?.state === "checking" || photo?.state === "refused") {
    return (
      <Bubble mine={mine} at={sentAt}>
        {texts.chatPhoto[photo.state]}
      </Bubble>
    )
  }
  const hidden = photo?.state === "blurred" && !revealed
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={hidden ? `${label}, ${texts.feed.tapToSee}` : label}
        disabled={photo === null}
        onPress={() => (hidden ? setRevealed(true) : setOpen(true))}
      >
        <Print photo={{ width: size.width, height: size.height, seed: seedOf(id) }} mine={mine}>
          <Animated.View
            style={[StyleSheet.absoluteFill, GENTLY, { opacity: sent === null ? 0.55 : 1 }]}
          >
            {/* The chat disappears, so the phone must not store a copy. */}
            <PhotoView inMemory photo={photo} local={local} hidden={hidden} />
          </Animated.View>
          {local !== undefined && (
            <Animated.View
              style={[
                StyleSheet.absoluteFill,
                GENTLY,
                { pointerEvents: "none", opacity: photo === null && sent !== null ? 1 : 0 },
              ]}
            >
              <EdgeLine radius={0} thickness={5} color={colors.butter} done={sent ?? 0} />
            </Animated.View>
          )}
          {sentAt !== null && (
            <Appear
              style={{
                position: "absolute",
                right: 8,
                bottom: 8,
                height: 24,
                justifyContent: "center",
                paddingHorizontal: 8,
                borderRadius: 12,
                backgroundColor: colors.label,
                pointerEvents: "none",
              }}
            >
              <On surface="pine">
                <Stamp at={sentAt} {...(mark !== null && { mark })} />
              </On>
            </Appear>
          )}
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
      {open && photo && <WholePhoto photo={photo} label={label} onClose={() => setOpen(false)} />}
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
  const fades = useReducedMotion()
  return (
    <Modal animationType={fades ? "fade" : "slide"} onRequestClose={onClose}>
      <SafeAreaProvider>
        <Whole photo={photo} label={label} onClose={onClose} />
      </SafeAreaProvider>
    </Modal>
  )
}

function Whole({ photo, label, onClose }: Parameters<typeof WholePhoto>[0]) {
  const texts = useTexts()
  return (
    <View accessibilityLabel={label} style={{ flex: 1, backgroundColor: colors.pine }}>
      <PhotoView inMemory photo={photo} fit="contain" />
      <CloseCorner label={texts.chatPhoto.closePhoto} onPress={onClose} />
    </View>
  )
}
