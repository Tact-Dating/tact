import { useRouter } from "expo-router"
import type { ReactNode } from "react"
import { ScrollView, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { useTexts } from "../texts/useTexts.ts"
import { Clock } from "./Clock.tsx"
import { BackButton } from "./icons.tsx"
import { Hills } from "./Paper.tsx"
import { On, useSurface } from "./surface.tsx"
import { Text } from "./Text.tsx"
import { surfaces } from "./theme.ts"

/** White like the chats, or `pine` for what is more than a list. */
export function SettingsScreen({
  surface = "white",
  ...props
}: {
  surface?: "white" | "pine"
  title: string
  footer?: ReactNode
  /** Where there is no way back that the router knows. */
  onBack?: () => void
  children: ReactNode
}) {
  return (
    <On surface={surface}>
      <Clock color={surfaces[surface].dark ? "light" : "dark"} />
      <Page {...props} />
    </On>
  )
}

function Page({
  title,
  footer,
  onBack,
  children,
}: {
  title: string
  onBack?: () => void
  footer?: ReactNode
  children: ReactNode
}) {
  const texts = useTexts()
  const { ground } = useSurface()
  const insets = useSafeAreaInsets()
  const router = useRouter()
  return (
    <View style={{ flex: 1, backgroundColor: ground }}>
      <Hills />
      <ScrollView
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
          onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace("/")))}
        />
        <Text look="title" accessibilityRole="header" style={{ marginTop: 8, marginBottom: 12 }}>
          {title}
        </Text>
        <View style={{ flex: 1 }}>{children}</View>
        {footer}
      </ScrollView>
    </View>
  )
}
