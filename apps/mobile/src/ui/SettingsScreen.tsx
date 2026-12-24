import { useRouter } from "expo-router"
import type { ReactNode } from "react"
import { ScrollView, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { useTexts } from "../texts/useTexts.ts"
import { BackButton } from "./icons.tsx"
import { Text } from "./Text.tsx"
import { colors } from "./theme.ts"

export function SettingsScreen({
  title,
  footer,
  children,
}: {
  title: string
  footer?: ReactNode
  children: ReactNode
}) {
  const texts = useTexts()
  const insets = useSafeAreaInsets()
  const router = useRouter()
  return (
    <ScrollView
      style={{ backgroundColor: colors.ground }}
      contentContainerStyle={{
        flexGrow: 1,
        width: "100%",
        maxWidth: 480,
        alignSelf: "center",
        paddingTop: insets.top + 8,
        paddingBottom: insets.bottom + 20,
        paddingHorizontal: 24,
      }}
    >
      <BackButton
        label={texts.common.back}
        onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}
      />
      <Text look="title" accessibilityRole="header" style={{ marginTop: 8, marginBottom: 12 }}>
        {title}
      </Text>
      <View style={{ flex: 1 }}>{children}</View>
      {footer}
    </ScrollView>
  )
}
