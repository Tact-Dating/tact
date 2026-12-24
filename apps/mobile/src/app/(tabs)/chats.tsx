import { useAtomValue } from "@effect/atom-react"
import type { ChatSummary } from "@tact/api"
import { AsyncResult } from "effect/reactivity"
import { useFocusEffect, useRouter } from "expo-router"
import type { ComponentType, ReactNode } from "react"
import { useCallback, useEffect } from "react"
import { FlatList, Image, Pressable, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { chatsAtom } from "../../api.ts"
import { inboxAtom, welcomeReadAtom } from "../../inbox/atoms.ts"
import { countOf, lineOf, listChats, needsYou, notListed } from "../../inbox/news.ts"
import { useNoticeClosed } from "../../safety/useNoticeClosed.ts"
import { sessionAtom } from "../../session.ts"
import { useTexts } from "../../texts/useTexts.ts"
import { LinkButton } from "../../ui/Button.tsx"
import { TextBar } from "../../ui/Loading.tsx"
import { Portrait } from "../../ui/Portrait.tsx"
import { TactPicture } from "../../ui/TactPicture.tsx"
import { Text } from "../../ui/Text.tsx"
import { colors } from "../../ui/theme.ts"
import { WhileLoading } from "../../ui/WhileLoading.tsx"
import { useLoaded } from "../../useLoaded.ts"
import { useNow } from "../../useNow.ts"
import { useOnReturn } from "../../useOnReturn.ts"

const StartTestChat: ComponentType | null =
  __DEV__ || process.env.EXPO_PUBLIC_TEST_TOOLS === "yes"
    ? require("../../dev/StartTestChat.tsx").StartTestChat
    : null

const NONE: ReadonlyArray<ChatSummary> = []

export default function ChatsTab() {
  const session = useAtomValue(sessionAtom)
  // Signed out: the welcome screen is moving in, and nothing can be loaded any more.
  if (session === null) return null
  return <Chats />
}

function Chats() {
  const texts = useTexts()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const result = useAtomValue(chatsAtom)
  const loaded = useLoaded(chatsAtom)
  const refresh = loaded.again
  const now = useNow()
  useFocusEffect(useCallback(() => refresh(), [refresh]))
  useOnReturn(refresh)
  useNoticeClosed(result)

  const inbox = useAtomValue(inboxAtom)
  const welcomeRead = useAtomValue(welcomeReadAtom)

  const chats = loaded.value ?? NONE
  // A match can open a chat while this screen is there.
  const missing = AsyncResult.isSuccess(result) ? notListed(chats, inbox).join() : ""
  useEffect(() => {
    if (missing !== "") refresh()
  }, [missing, refresh])

  const open = listChats(chats, inbox, now)
  const lost = loaded.value !== undefined && AsyncResult.isFailure(result)
  const tactCount = welcomeRead ? 0 : 1
  const openTact = () => router.push("/tact")

  return (
    <View style={{ flex: 1, paddingTop: insets.top + 24, paddingHorizontal: 24 }}>
      <Text look="huge" accessibilityRole="header">
        {texts.chats.title}
      </Text>
      <FlatList
        data={open}
        keyExtractor={({ chat }) => chat.id}
        contentContainerStyle={{ paddingVertical: 16 }}
        refreshing={false}
        onRefresh={refresh}
        renderItem={({ item }) => (
          <ChatRow
            picture={<Portrait size={68} photo={item.chat.photo} />}
            name={item.chat.peer.name}
            line={lineOf(item, now, texts)}
            stands={needsYou(item.news)}
            count={countOf(item.news)}
            onPress={() => router.push({ pathname: "/chat/[id]", params: { id: item.chat.id } })}
          />
        )}
        ListHeaderComponent={
          // The list from before still stands under this.
          lost ? (
            <View style={{ alignItems: "flex-start" }}>
              <Text color={colors.quiet}>{texts.common.unreachable}</Text>
              <LinkButton
                label={texts.common.tryAgain}
                onPress={loaded.again}
                style={{ marginLeft: -8 }}
              />
            </View>
          ) : undefined
        }
        ListEmptyComponent={
          loaded.value !== undefined ? (
            <OnlyTact count={tactCount} onPress={openTact} />
          ) : (
            <WhileLoading loaded={loaded}>
              {[0, 1, 2].map((at) => (
                <PlaceOfChat key={at} at={at} />
              ))}
            </WhileLoading>
          )
        }
        ListFooterComponent={
          open.length > 0 || loaded.value === undefined ? (
            <ChatRow
              picture={<TactPicture size={68} />}
              name="Tact"
              line={texts.tact.about}
              stands={false}
              count={tactCount}
              onPress={openTact}
            />
          ) : undefined
        }
      />
      {StartTestChat && (
        <View style={{ paddingBottom: 20 }}>
          <StartTestChat />
        </View>
      )}
    </View>
  )
}

/** Where a chat will be in the list. */
const PlaceOfChat = ({ at }: { at: number }) => (
  <View style={{ minHeight: 96, flexDirection: "row", alignItems: "center", gap: 16 }}>
    <Portrait loading size={68} after={at * 300} />
    <View style={{ flex: 1, gap: 12 }}>
      <TextBar width={[112, 86, 128][at] ?? 100} height={16} after={at * 150} />
      <TextBar width={[176, 204, 150][at] ?? 170} height={12} after={at * 150 + 100} />
    </View>
  </View>
)

/** Large while it is the only chat, so that the first look at this screen is not an empty one. */
function OnlyTact({ count, onPress }: { count: number; onPress: () => void }) {
  const texts = useTexts()
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({ marginTop: 8, opacity: pressed ? 0.6 : 1 })}
    >
      <View
        style={{
          height: 236,
          marginBottom: 16,
          borderRadius: 26,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: colors.deepBurgundy,
        }}
      >
        <Image
          accessible={false}
          source={require("../../../assets/hands.png")}
          style={{ width: 228, height: 172 }}
        />
        <View style={{ position: "absolute", top: 16, right: 16 }}>
          <Count count={count} light />
        </View>
      </View>
      <Text look="strong" style={{ fontSize: 18, lineHeight: 24 }}>
        Tact
      </Text>
      <Text look="small" color={colors.soft} style={{ fontSize: 15 }}>
        {texts.tact.first}
      </Text>
    </Pressable>
  )
}

/** How much there is to see in a chat. Nothing at 0. */
function Count({ count, light = false }: { count: number; light?: boolean }) {
  const texts = useTexts()
  if (count === 0) return null
  return (
    <View
      style={{
        minWidth: 26,
        height: 26,
        paddingHorizontal: 7,
        borderRadius: 13,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: light ? colors.shared : colors.burgundy,
      }}
    >
      <Text
        look="strong"
        color={light ? colors.onShared : colors.text}
        accessibilityLabel={texts.chats.new(count)}
        style={{ fontSize: 14, lineHeight: 18 }}
      >
        {count > 99 ? "99+" : count}
      </Text>
    </View>
  )
}

function ChatRow({
  picture,
  name,
  line,
  stands,
  count,
  onPress,
}: {
  picture: ReactNode
  name: string
  line: string
  /** The line is about something to do, so it is brighter than the others. */
  stands: boolean
  count: number
  onPress: () => void
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 96,
        paddingVertical: 14,
        flexDirection: "row",
        alignItems: "center",
        gap: 16,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      {picture}
      <View style={{ flex: 1, gap: 2 }}>
        <Text look="strong" style={{ fontSize: 18, lineHeight: 24 }}>
          {name}
        </Text>
        <Text look="small" color={stands ? colors.text : colors.quiet} style={{ fontSize: 15 }}>
          {line}
        </Text>
      </View>
      <Count count={count} />
    </Pressable>
  )
}
