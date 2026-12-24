import type { ComponentProps, ReactNode } from "react"
import { View } from "react-native"
import { Screen } from "../ui/Screen.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"
import { FaceWindow } from "./FaceWindow.tsx"

/** The window of the face check, with words above and buttons below. */
export function ScanLayout({
  title,
  hint,
  onBack,
  footer,
  ...window
}: ComponentProps<typeof FaceWindow> & {
  title: string
  hint: string
  onBack?: (() => void) | undefined
  footer?: ReactNode
}) {
  return (
    <Screen {...(onBack && { onBack })}>
      <View accessibilityLiveRegion="polite" style={{ minHeight: 92, gap: 8 }}>
        <Text look="step" accessibilityRole="header" style={{ textAlign: "center" }}>
          {title}
        </Text>
        <Text color={colors.quiet} style={{ textAlign: "center" }}>
          {hint}
        </Text>
      </View>
      <FaceWindow {...window} />
      <View style={{ minHeight: 54, justifyContent: "flex-end", gap: 10 }}>{footer}</View>
    </Screen>
  )
}
