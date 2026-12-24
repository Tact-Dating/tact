import { Modal, Pressable, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { LinkButton, MainButton } from "./Button.tsx"
import { Problem, Text } from "./Text.tsx"
import { colors, night } from "./theme.ts"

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
  const insets = useSafeAreaInsets()
  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: "flex-end" }}>
        <Pressable
          accessibilityLabel={keep}
          onPress={onClose}
          style={{ position: "absolute", inset: 0, backgroundColor: "rgba(6,7,12,0.72)" }}
        />
        <View
          accessibilityViewIsModal
          style={{
            width: "100%",
            maxWidth: 480,
            alignSelf: "center",
            gap: 10,
            paddingTop: 28,
            paddingHorizontal: 24,
            paddingBottom: insets.bottom + 20,
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            backgroundColor: night.text,
          }}
        >
          <Text look="sheet" accessibilityRole="header">
            {title}
          </Text>
          <Text color={colors.soft} style={{ marginBottom: 6 }}>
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
        </View>
      </View>
    </Modal>
  )
}
