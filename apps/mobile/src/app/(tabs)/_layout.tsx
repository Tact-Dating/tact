import { useAtomValue } from "@effect/atom-react"
import { hasWithdrawn } from "@tact/api"
import { Tabs } from "expo-router/js-tabs"
import { Hidden } from "../../account/Hidden.tsx"
import { sessionAtom } from "../../session.ts"
import { useTexts } from "../../texts/useTexts.ts"
import { TabIcon } from "../../ui/icons.tsx"
import { colors } from "../../ui/theme.ts"

export default function TabsLayout() {
  const texts = useTexts()
  const session = useAtomValue(sessionAtom)
  if (session !== null && hasWithdrawn(session.me)) return <Hidden />
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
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
          tabBarAccessibilityLabel: texts.chats.title,
          tabBarIcon: ({ focused }) => <TabIcon tab="chats" focused={focused} />,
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
