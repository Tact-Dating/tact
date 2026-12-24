import type { ComponentProps, ReactNode } from "react"
import { View } from "react-native"
import { LightButton, useBrightScreen } from "../ui/light.tsx"
import { Screen, ScreenCorner } from "../ui/Screen.tsx"
import { Text } from "../ui/Text.tsx"
import { colors, litColors } from "../ui/theme.ts"
import { FaceWindow } from "./FaceWindow.tsx"

/** The window of the face check, with words above and buttons below. */
export function ScanLayout({
  title,
  hint,
  onBack,
  footer,
  light = false,
  onLight,
  ...window
}: Omit<ComponentProps<typeof FaceWindow>, "lit"> & {
  title: string
  hint: string
  onBack?: (() => void) | undefined
  footer?: ReactNode
  /** The screen is white and bright, for a dark room. */
  light?: boolean
  /** Without it there is no button for the light. */
  onLight?: (on: boolean) => void
}) {
  useBrightScreen(light)
  const screen = (
    <Screen lit={light} {...(onBack && { onBack })}>
      <View accessibilityLiveRegion="polite" style={{ minHeight: 92, gap: 8 }}>
        <Text
          look="step"
          accessibilityRole="header"
          color={light ? litColors.text : colors.text}
          style={{ textAlign: "center" }}
        >
          {title}
        </Text>
        <Text color={light ? litColors.text : colors.quiet} style={{ textAlign: "center" }}>
          {hint}
        </Text>
      </View>
      <FaceWindow {...window} lit={light} />
      <View style={{ minHeight: 54, justifyContent: "flex-end", gap: 10 }}>{footer}</View>
    </Screen>
  )
  if (!onLight) return screen
  // Next to the way back, where it covers neither the face nor the words.
  return (
    <ScreenCorner value={<LightButton on={light} onPress={() => onLight(!light)} />}>
      {screen}
    </ScreenCorner>
  )
}
