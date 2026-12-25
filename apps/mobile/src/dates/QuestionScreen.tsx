import type { ReactNode } from "react"
import { CoverScreen } from "../ui/CoverScreen.tsx"
import type { SceneName } from "../ui/Scene.tsx"
import { Screen } from "../ui/Screen.tsx"
import type { SurfaceName } from "../ui/theme.ts"

/** A question that fills the screen. Going back leads to the chat, where it can be answered later. */
export function QuestionScreen({
  surface = "pine",
  onClose,
  children,
  ...picture
}: {
  surface?: SurfaceName
  /** The picture over the question. */
  scene?: SceneName
  top?: () => ReactNode
  topHeight?: number
  onClose: () => void
  children: ReactNode
}) {
  return (
    <CoverScreen onBack={onClose}>
      <Screen surface={surface} onBack={onClose} {...picture}>
        {children}
      </Screen>
    </CoverScreen>
  )
}
