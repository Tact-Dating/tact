import type { ReactNode } from "react"
import { Modal, View } from "react-native"
import type { SceneName } from "../ui/Scene.tsx"
import { Screen } from "../ui/Screen.tsx"
import type { SurfaceName } from "../ui/theme.ts"

/** A question that fills the screen. Going back leads to the chat, where it can be answered later. */
export function QuestionScreen({
  surface = "pine",
  onBack,
  onClose,
  children,
  ...picture
}: {
  surface?: SurfaceName
  /** The picture over the question. */
  scene?: SceneName
  top?: () => ReactNode
  topHeight?: number
  /** To the question before this one. Without it, back leads to the chat. */
  onBack?: () => void
  onClose: () => void
  children: ReactNode
}) {
  return (
    <Modal transparent animationType="fade" onRequestClose={onBack ?? onClose}>
      <View accessibilityViewIsModal style={{ flex: 1 }}>
        <Screen surface={surface} onBack={onBack ?? onClose} {...picture}>
          {children}
        </Screen>
      </View>
    </Modal>
  )
}
