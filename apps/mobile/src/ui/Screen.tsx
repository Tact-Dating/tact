import type { ReactNode } from "react"
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { useTexts } from "../texts/useTexts.ts"
import { BackButton } from "./icons.tsx"
import { type Look, looks } from "./theme.ts"

/**
 * One step on its own screen: content at the top and in the middle, the way
 * forward at the bottom. On a small phone it scrolls instead of being cut off.
 */
export function Screen({
  on = "light",
  background = looks[on].background,
  behind,
  onBack,
  children,
}: {
  on?: Look
  background?: string
  /** A picture that fills the whole screen behind the content. */
  behind?: ReactNode
  onBack?: () => void
  children: ReactNode
}) {
  const texts = useTexts()
  const insets = useSafeAreaInsets()
  return (
    <View style={{ flex: 1, backgroundColor: background }}>
      {behind}
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          alwaysBounceVertical={false}
          contentContainerStyle={{
            flexGrow: 1,
            width: "100%",
            maxWidth: 480,
            alignSelf: "center",
            paddingTop: insets.top + (onBack ? 8 : 24),
            paddingBottom: Math.max(insets.bottom + 8, 28),
            paddingHorizontal: 26,
          }}
        >
          {onBack && <BackButton label={texts.common.back} on={on} onPress={onBack} />}
          <View style={{ flex: 1, justifyContent: "space-between", gap: 24, marginTop: 8 }}>
            {children}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  )
}
