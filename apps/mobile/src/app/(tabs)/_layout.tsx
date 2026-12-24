import { useAtomValue } from "@effect/atom-react"
import { hasWithdrawn } from "@tact/api"
import { Tabs } from "expo-router/js-tabs"
import { Easing } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { Hidden } from "../../account/Hidden.tsx"
import { useInbox } from "../../inbox/atoms.ts"
import { sessionAtom } from "../../session.ts"
import { useTexts } from "../../texts/useTexts.ts"
import { TabIcon } from "../../ui/icons.tsx"
import { EDGE, TornEdge } from "../../ui/Paper.tsx"
import { colors } from "../../ui/theme.ts"
import { useReducedMotion } from "../../ui/useReducedMotion.ts"

/** The router's own is over before anyone sees it. */
const SWITCH = {
  animation: "timing",
  config: { duration: 240, easing: Easing.out(Easing.cubic) },
} as const

/** Without what the phone itself needs below it. */
const BAR = 62

export default function TabsLayout() {
  const session = useAtomValue(sessionAtom)
  if (session !== null && hasWithdrawn(session.me)) return <Hidden />
  // Signed out: the welcome screen is moving in, and there is no inbox any more.
  return session === null ? <Bar hasNews={false} /> : <BarWithInbox />
}

const BarWithInbox = () => <Bar hasNews={useInbox()} />

function Bar({ hasNews }: { hasNews: boolean }) {
  const texts = useTexts()
  const fades = useReducedMotion()
  const insets = useSafeAreaInsets()
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        // A short way to the side while they fade: tabs lie next to each other. Only a
        // screen that goes deeper slides in as a whole.
        animation: fades ? "fade" : "shift",
        transitionSpec: SWITCH,
        sceneStyle: { backgroundColor: colors.pine },
        tabBarShowLabel: false,
        tabBarStyle: {
          height: BAR + insets.bottom,
          paddingTop: 8,
          backgroundColor: colors.paper,
          borderTopWidth: 0,
          elevation: 0,
          boxShadow: "0 -4px 10px rgba(10,30,27,0.2)",
        },
        // Its points stand out over the screen, which goes on behind them.
        tabBarBackground: () => (
          <TornEdge color={colors.paper} fiber={false} style={{ top: 1 - EDGE }} />
        ),
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: texts.feed.title,
          tabBarAccessibilityLabel: texts.feed.title,
          tabBarIcon: ({ focused }) => <TabIcon tab="people" focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="chats"
        options={{
          title: texts.chats.title,
          tabBarAccessibilityLabel: hasNews ? texts.chats.titleNew : texts.chats.title,
          tabBarIcon: ({ focused }) => <TabIcon tab="chats" focused={focused} hasNews={hasNews} />,
        }}
      />
      <Tabs.Screen
        name="you"
        options={{
          title: texts.you.title,
          tabBarAccessibilityLabel: texts.you.title,
          tabBarIcon: ({ focused }) => <TabIcon tab="you" focused={focused} />,
        }}
      />
    </Tabs>
  )
}
