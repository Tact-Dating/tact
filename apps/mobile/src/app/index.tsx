import { useAtomRefresh, useAtomValue } from "@effect/atom-react"
import { type ChatSummary, hasWithdrawn } from "@tact/api"
import { AsyncResult } from "effect/reactivity"
import { useFocusEffect, useRouter } from "expo-router"
import type { ComponentType } from "react"
import { useCallback } from "react"
import { FlatList, Pressable, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { Hidden } from "../account/Hidden.tsx"
import { chatsAtom } from "../api.ts"
import { timeLeft } from "../chat/timeLeft.ts"
import { sessionAtom } from "../session.ts"
import { useTexts } from "../texts/useTexts.ts"
import { LinkButton } from "../ui/Button.tsx"
import { CogButton } from "../ui/icons.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"
import { useNow } from "../useNow.ts"
import { useOnReturn } from "../useOnReturn.ts"

const StartTestChat: ComponentType | null =
  __DEV__ || process.env.EXPO_PUBLIC_TEST_TOOLS === "yes"
    ? require("../dev/StartTestChat.tsx").StartTestChat
    : null

const cardColors = [colors.coral, colors.lilac, colors.sky, colors.sun]

export default function Home() {
  const session = useAtomValue(sessionAtom)
  // Signed out: the welcome screen is moving in, and nothing can be loaded any more.
  if (session === null) return null
  return hasWithdrawn(session.me) ? <Hidden /> : <Chats />
}

function Chats() {
  const texts = useTexts()
  const insets = useSafeAreaInsets()
  const router = useRouter()
  const result = useAtomValue(chatsAtom)
  const refresh = useAtomRefresh(chatsAtom)
  const now = useNow()
  useFocusEffect(useCallback(() => refresh(), [refresh]))
  useOnReturn(refresh)

  const chats = AsyncResult.getOrElse(result, (): ReadonlyArray<ChatSummary> => [])
  const open = chats.filter((chat) => chat.endsAt === null || chat.endsAt > now)

  return (
    <View style={{ flex: 1, paddingTop: insets.top + 24, paddingHorizontal: 20 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Text look="title" accessibilityRole="header">
          {texts.chats.title}
        </Text>
        {/* Moves to the own profile once there is one. */}
        <CogButton label={texts.settings.title} onPress={() => router.push("/settings")} />
      </View>
      <FlatList
        data={open}
        keyExtractor={(chat) => chat.id}
        contentContainerStyle={{ gap: 14, paddingVertical: 20 }}
        refreshing={false}
        onRefresh={refresh}
        renderItem={({ item, index }) => (
          <ChatCard chat={item} now={now} color={cardColors[index % cardColors.length]} />
        )}
        ListEmptyComponent={
          AsyncResult.isFailure(result) ? (
            <View style={{ alignItems: "flex-start" }}>
              <Text color={colors.soft}>{texts.common.unreachable}</Text>
              <LinkButton
                label={texts.common.tryAgain}
                onPress={refresh}
                style={{ marginLeft: -8 }}
              />
            </View>
          ) : AsyncResult.isSuccess(result) ? (
            <Text color={colors.soft}>{texts.chats.empty}</Text>
          ) : undefined
        }
      />
      {StartTestChat && (
        <View style={{ paddingBottom: insets.bottom + 20 }}>
          <StartTestChat />
        </View>
      )}
    </View>
  )
}

function ChatCard({
  chat,
  now,
  color,
}: {
  chat: ChatSummary
  now: number
  color: string | undefined
}) {
  const router = useRouter()
  const texts = useTexts()
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push({ pathname: "/chat/[id]", params: { id: chat.id } })}
      style={({ pressed }) => ({
        padding: 18,
        gap: 4,
        borderRadius: 20,
        backgroundColor: color,
        opacity: pressed ? 0.75 : 1,
      })}
    >
      <Text look="strong">{chat.peer.name}</Text>
      <Text look="small">{timeLeft(chat.endsAt, now, texts)}</Text>
    </Pressable>
  )
}
