import type { ReactNode } from "react"
import { Modal, ScrollView, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { useTexts } from "../texts/useTexts.ts"
import { BackButton } from "../ui/icons.tsx"

/** A question that fills the screen. Going back leads to the chat, where it can be answered later. */
export function QuestionScreen({
  background,
  behind,
  top,
  onBack,
  onClose,
  children,
}: {
  background: string
  /** A picture behind the upper part. */
  behind?: ReactNode
  top?: ReactNode
  /** To the question before this one. Without it, back leads to the chat. */
  onBack?: () => void
  onClose: () => void
  children: ReactNode
}) {
  const texts = useTexts()
  const insets = useSafeAreaInsets()
  return (
    <Modal transparent animationType="fade" onRequestClose={onBack ?? onClose}>
      <View accessibilityViewIsModal style={{ flex: 1, backgroundColor: background }}>
        {behind}
        <ScrollView
          alwaysBounceVertical={false}
          contentContainerStyle={{
            flexGrow: 1,
            width: "100%",
            maxWidth: 480,
            alignSelf: "center",
            paddingTop: insets.top + 8,
            paddingBottom: Math.max(insets.bottom + 4, 18),
            paddingHorizontal: 24,
          }}
        >
          <BackButton
            label={onBack === undefined ? texts.dates.back : texts.common.back}
            onPress={onBack ?? onClose}
          />
          {top}
          <View style={{ flex: 1, minHeight: 24 }} />
          {children}
        </ScrollView>
      </View>
    </Modal>
  )
}
