import { useRouter } from "expo-router"
import { StatusBar } from "expo-status-bar"
import type { ReactNode } from "react"
import { ScrollView, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { useTexts } from "../texts/useTexts.ts"
import { BackButton } from "./icons.tsx"
import { Hills } from "./Paper.tsx"
import { BACK_LEFT, BACK_TOP, bottomSpace } from "./space.ts"
import { On, useSurface } from "./surface.tsx"
import { Text } from "./Text.tsx"
import { surfaces } from "./theme.ts"

/** What stays free next to the words. */
const SIDE = 24

/** White like the chats, or `pine` for what is more than a list. */
export function SettingsScreen({
  surface = "white",
  ...props
}: {
  surface?: "white" | "pine"
  title: string
  footer?: ReactNode
  children: ReactNode
}) {
  return (
    <On surface={surface}>
      <StatusBar style={surfaces[surface].dark ? "light" : "dark"} />
      <Page {...props} />
    </On>
  )
}

function Page({
  title,
  footer,
  children,
}: {
  title: string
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
          paddingTop: insets.top + BACK_TOP,
          paddingBottom: bottomSpace(insets),
          paddingHorizontal: SIDE,
        }}
      >
        <View style={{ marginLeft: BACK_LEFT - SIDE }}>
          <BackButton
            label={texts.common.back}
            onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}
          />
        </View>
        <Text look="title" accessibilityRole="header" style={{ marginTop: 8, marginBottom: 12 }}>
          {title}
        </Text>
        <View style={{ flex: 1 }}>{children}</View>
        {footer}
      </ScrollView>
    </View>
  )
}
