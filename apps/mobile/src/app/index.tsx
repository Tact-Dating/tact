import { useAtomRefresh, useAtomValue } from "@effect/atom-react"
import { type ChatSummary, hasWithdrawn } from "@tact/api"
import { AsyncResult } from "effect/reactivity"
import { useFocusEffect, useRouter } from "expo-router"
import type { ComponentType } from "react"
import { useCallback } from "react"
import { FlatList, Image, Pressable, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { Hidden } from "../account/Hidden.tsx"
import { chatsAtom } from "../api.ts"
import { timeLeft } from "../chat/timeLeft.ts"
import { sessionAtom } from "../session.ts"
import { useTexts } from "../texts/useTexts.ts"
import { LinkButton } from "../ui/Button.tsx"
import { CogButton } from "../ui/icons.tsx"
import { Portrait } from "../ui/Portrait.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"
import { useNow } from "../useNow.ts"
import { useOnReturn } from "../useOnReturn.ts"

const StartTestChat: ComponentType | null =
  __DEV__ || process.env.EXPO_PUBLIC_TEST_TOOLS === "yes"
    ? require("../dev/StartTestChat.tsx").StartTestChat
    : null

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
    <View style={{ flex: 1, paddingTop: insets.top + 24, paddingHorizontal: 24 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Text look="huge" accessibilityRole="header">
          {texts.chats.title}
        </Text>
        {/* Moves to the own profile once there is one. */}
        <CogButton label={texts.settings.title} onPress={() => router.push("/settings")} />
      </View>
      <FlatList
        data={open}
        keyExtractor={(chat) => chat.id}
        contentContainerStyle={{ paddingVertical: 16 }}
        refreshing={false}
        onRefresh={refresh}
        renderItem={({ item }) => <ChatRow chat={item} now={now} />}
        ListEmptyComponent={
          AsyncResult.isFailure(result) ? (
            <View style={{ alignItems: "flex-start" }}>
              <Text color={colors.quiet}>{texts.common.unreachable}</Text>
              <LinkButton
                label={texts.common.tryAgain}
                onPress={refresh}
                style={{ marginLeft: -8 }}
              />
            </View>
          ) : AsyncResult.isSuccess(result) ? (
            <NoChats />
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

/** The same picture as on the icon, so that the first look at this screen is not an empty one. */
function NoChats() {
  const texts = useTexts()
  return (
    <View style={{ gap: 18, marginTop: 8 }}>
      <View
        accessible={false}
        style={{
          height: 236,
          borderRadius: 26,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: colors.deepBurgundy,
        }}
      >
        <Image source={require("../../assets/hands.png")} style={{ width: 228, height: 172 }} />
      </View>
      <Text color={colors.soft}>{texts.chats.empty}</Text>
    </View>
  )
}

function ChatRow({ chat, now }: { chat: ChatSummary; now: number }) {
  const router = useRouter()
  const texts = useTexts()
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push({ pathname: "/chat/[id]", params: { id: chat.id } })}
      style={({ pressed }) => ({
        minHeight: 96,
        paddingVertical: 14,
        flexDirection: "row",
        alignItems: "center",
        gap: 16,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Portrait size={68} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text look="strong" style={{ fontSize: 18, lineHeight: 24 }}>
          {chat.peer.name}
        </Text>
        <Text look="small" color={colors.quiet}>
          {timeLeft(chat.endsAt, now, texts)}
        </Text>
      </View>
    </Pressable>
  )
}
