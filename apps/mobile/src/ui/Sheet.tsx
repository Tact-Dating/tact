import type { ReactNode } from "react"
import { Modal, Pressable, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { LinkButton, MainButton } from "./Button.tsx"
import { Problem, Text } from "./Text.tsx"
import { colors } from "./theme.ts"

/**
 * What comes up from the bottom of the screen. Everything that does so stands on
 * this one, so that it looks the same. For a plain question with two answers there
 * is `Sheet`. It can't be pulled, so it has no handle.
 */
export function BottomSheet({
  close,
  onClose,
  children,
}: {
  /** What a tap next to the sheet does, for screen readers. */
  close: string
  onClose: () => void
  children: ReactNode
}) {
  const insets = useSafeAreaInsets()
  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: "flex-end" }}>
        <Pressable
          accessibilityLabel={close}
          onPress={onClose}
          style={{ position: "absolute", inset: 0, backgroundColor: colors.shade }}
        />
        <View
          accessibilityViewIsModal
          style={{
            width: "100%",
            maxWidth: 480,
            alignSelf: "center",
            gap: 8,
            paddingTop: 30,
            paddingHorizontal: 24,
            paddingBottom: insets.bottom + 16,
            borderTopLeftRadius: 28,
            borderTopRightRadius: 28,
            backgroundColor: colors.sheet,
          }}
        >
          {children}
        </View>
      </View>
    </Modal>
  )
}

/** A question that comes up from the bottom of the screen. */
export function Sheet({
  title,
  action,
  keep,
  waiting,
  problem,
  onAction,
  onClose,
  text,
  danger = false,
}: {
  title: string
  action: string
  /** The way out, in words that say what happens then. */
  keep: string
  waiting: boolean
  problem: string | null
  onAction: () => void
  onClose: () => void
  text: string
  /** The action can't be undone, so staying is the main button. */
  danger?: boolean
}) {
  return (
    <BottomSheet close={keep} onClose={onClose}>
      <Text look="title" accessibilityRole="header">
        {title}
      </Text>
      <Text color={colors.quiet} style={{ marginBottom: 14 }}>
        {text}
      </Text>
      <Problem text={problem} />
      {danger ? (
        <>
          <MainButton label={keep} disabled={waiting} onPress={onClose} />
          <LinkButton
            danger
            label={action}
            disabled={waiting}
            onPress={onAction}
            style={{ alignSelf: "center" }}
          />
        </>
      ) : (
        <>
          <MainButton label={action} disabled={waiting} onPress={onAction} />
          <LinkButton label={keep} onPress={onClose} style={{ alignSelf: "center" }} />
        </>
      )}
    </BottomSheet>
  )
}
