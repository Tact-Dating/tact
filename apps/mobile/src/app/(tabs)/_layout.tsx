import { useAtomValue } from "@effect/atom-react"
import { hasWithdrawn } from "@tact/api"
import { Tabs } from "expo-router/js-tabs"
import { Easing } from "react-native"
import { Hidden } from "../../account/Hidden.tsx"
import { useInbox } from "../../inbox/atoms.ts"
import { sessionAtom } from "../../session.ts"
import { useTexts } from "../../texts/useTexts.ts"
import { TabIcon } from "../../ui/icons.tsx"
import { colors } from "../../ui/theme.ts"
import { useReducedMotion } from "../../ui/useReducedMotion.ts"

/** The router's own is over before anyone sees it. */
const SWITCH = {
  animation: "timing",
  config: { duration: 240, easing: Easing.out(Easing.cubic) },
} as const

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
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        // A short way to the side while they fade: tabs lie next to each other. Only a
        // screen that goes deeper slides in as a whole.
        animation: fades ? "fade" : "shift",
        transitionSpec: SWITCH,
        sceneStyle: { backgroundColor: colors.ground },
        tabBarShowLabel: false,
        tabBarStyle: { backgroundColor: colors.ground, borderTopWidth: 0, elevation: 0 },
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
