import { useAtomValue } from "@effect/atom-react"
import type { ChatSummary } from "@tact/api"
import { AsyncResult } from "effect/reactivity"
import { useIsFocused, useRouter } from "expo-router"
import type { ComponentType, ReactNode } from "react"
import { useEffect, useMemo } from "react"
import { FlatList, Pressable, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { chatsAtom, invitedAtom } from "../../api.ts"
import { rememberedAtom } from "../../chat/atoms.ts"
import { missedChats } from "../../chat/remembered.ts"
import { useChats } from "../../chat/useChats.ts"
import { inboxAtom, welcomeReadAtom } from "../../inbox/atoms.ts"
import { countOf, endOf, type ListedChat, lineOf, listChats, notListed } from "../../inbox/news.ts"
import { InvitedStrip } from "../../invites/InvitedStrip.tsx"
import { useReach } from "../../offline/useReach.ts"
import { useNoticeClosed } from "../../safety/useNoticeClosed.ts"
import { sessionAtom } from "../../session.ts"
import { useShownName, useTexts } from "../../texts/useTexts.ts"
import { LinkButton } from "../../ui/Button.tsx"
import { Clock } from "../../ui/Clock.tsx"
import { TextBar } from "../../ui/Loading.tsx"
import { PersonPhoto } from "../../ui/Person.tsx"
import { useShapes } from "../../ui/shapes.ts"
import { On } from "../../ui/surface.tsx"
import { TactPhoto } from "../../ui/TactPicture.tsx"
import { Text } from "../../ui/Text.tsx"
import { colors, surfaces } from "../../ui/theme.ts"
import { WhileLoading } from "../../ui/WhileLoading.tsx"
import { useKeepFresh } from "../../useKeepFresh.ts"
import { useNow } from "../../useNow.ts"

const StartTestChat: ComponentType | null =
  __DEV__ || process.env.EXPO_PUBLIC_TEST_TOOLS === "yes"
    ? require("../../dev/StartTestChat.tsx").StartTestChat
    : null

const NONE: ReadonlyArray<ChatSummary> = []
const NOBODY: ReadonlyArray<ListedChat> = []

export default function ChatsTab() {
  const session = useAtomValue(sessionAtom)
  // Signed out: the welcome screen is moving in, and nothing can be loaded any more.
  if (session === null) return null
  return <Chats />
}

function Chats() {
  const texts = useTexts()
  const shown = useShownName()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const result = useAtomValue(chatsAtom)
  const loaded = useChats()
  const refresh = loaded.again
  const focused = useIsFocused()
  const now = useNow()
  useKeepFresh(chatsAtom)
  useKeepFresh(invitedAtom)
  useNoticeClosed(result)

  const inbox = useAtomValue(inboxAtom)
  const welcomeRead = useAtomValue(welcomeReadAtom)

  const chats = loaded.value ?? NONE
  // A match can open a chat while this screen is there.
  const missing = AsyncResult.isSuccess(result) ? notListed(chats, inbox).join() : ""
  useEffect(() => {
    if (missing !== "") refresh()
  }, [missing, refresh])

  const open = useMemo(() => listChats(chats, inbox, now), [chats, inbox, now])
  const waits = useShapes(loaded.value === undefined && !loaded.failed)
  // Without internet nobody has to do anything, and it comes back by itself.
  const reach = useReach()
  const lost = loaded.value !== undefined && AsyncResult.isFailure(result) && reach === "ok"
  const missed = missedChats(useAtomValue(rememberedAtom), inbox, now)
  const closed = useAtomValue(sessionAtom)?.me.faceCheck.state === "neededAgain"
  const tactCount = welcomeRead ? 0 : 1

  return (
    <On surface="white">
      {focused && <Clock color="dark" />}
      <View style={{ flex: 1, backgroundColor: surfaces.white.ground }}>
        <Text
          look="huge"
          accessibilityRole="header"
          style={{ marginTop: insets.top + 16, marginHorizontal: 24 }}
        >
          {texts.chats.title}
        </Text>
        <FlatList
          data={waits ? NOBODY : open}
          keyExtractor={({ chat }) => chat.id}
          contentContainerStyle={{ paddingVertical: 24, paddingHorizontal: 24 }}
          refreshing={false}
          onRefresh={refresh}
          renderItem={({ item, index }) => {
            return (
              <ChatRow
                picture={<PersonPhoto {...PHOTO} at={index} photo={item.chat.photo} />}
                name={shown(item.chat.peer.name)}
                line={lineOf(item, now, texts)}
                below={endOf(item, now, texts)}
                count={countOf(item.news)}
                onPress={() =>
                  router.push({ pathname: "/chat/[id]", params: { id: item.chat.id } })
                }
              />
            )
          }}
          ListHeaderComponent={
            <>
              {/* The list from before still stands under this. */}
              {lost && (
                <View style={{ alignItems: "flex-start" }}>
                  <Text color="soft">{texts.common.unreachable}</Text>
                  <LinkButton
                    label={texts.common.tryAgain}
                    onPress={loaded.again}
                    style={{ marginLeft: -8 }}
                  />
                </View>
              )}
              <InvitedStrip />
            </>
          }
          ListEmptyComponent={
            loaded.value === undefined || waits ? (
              <WhileLoading loaded={loaded}>
                {[0, 1, 2].map((at) => (
                  <PlaceOfChat key={at} at={at} />
                ))}
              </WhileLoading>
            ) : undefined
          }
          ListFooterComponent={
            <>
              {missed.map(({ id, name }, at) => (
                <ChatRow
                  key={id}
                  picture={<PersonPhoto {...PHOTO} at={open.length + at} photo={null} />}
                  name={shown(name)}
                  line={texts.offline.missed}
                  below={texts.offline.missedText}
                  count={0}
                  onPress={() => router.push({ pathname: "/chat/[id]", params: { id } })}
                />
              ))}
              <ChatRow
                picture={<TactPhoto {...PHOTO} at={open.length} />}
                name="Tact"
                line={
                  closed
                    ? texts.chats.needsCheck
                    : tactCount > 0
                      ? texts.chats.newMessages(tactCount)
                      : texts.tact.about
                }
                below={closed ? texts.chats.closedUntil : texts.tact.first}
                count={closed ? 1 : tactCount}
                onPress={() => router.push(closed ? "/face-check" : "/tact")}
              />
            </>
          }
        />
        {StartTestChat && (
          <View style={{ paddingBottom: 24, paddingHorizontal: 24 }}>
            <StartTestChat />
          </View>
        )}
      </View>
    </On>
  )
}

/** The size of the photos. */
const PHOTO = { width: 108, height: 128 }

/** Where a chat will be in the list. */
const PlaceOfChat = ({ at }: { at: number }) => (
  <View style={{ marginBottom: 20, flexDirection: "row", alignItems: "center", gap: 18 }}>
    <PersonPhoto {...PHOTO} loading at={at} />
    <View style={{ flex: 1, gap: 12 }}>
      <TextBar width={[112, 86, 128][at] ?? 100} height={20} after={at * 150} />
      <TextBar width={[176, 204, 150][at] ?? 170} height={13} after={at * 150 + 100} />
      <TextBar width={[140, 120, 160][at] ?? 130} height={13} after={at * 150 + 200} />
    </View>
  </View>
)

function ChatRow({
  picture,
  name,
  line,
  below,
  count,
  onPress,
}: {
  picture: ReactNode
  name: string
  line: string
  /** Less important, under the line. */
  below?: string | null
  /** How much there is to see in the chat. */
  count: number
  onPress: () => void
}) {
  const texts = useTexts()
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        marginBottom: 20,
        flexDirection: "row",
        alignItems: "center",
        gap: 18,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      {picture}
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Text look="heading" style={{ flexShrink: 1, fontSize: 29, lineHeight: 34 }}>
            {name}
          </Text>
          {count > 0 && (
            <View
              accessible
              accessibilityLabel={texts.chats.new(count)}
              style={{ width: 11, height: 11, borderRadius: 6, backgroundColor: colors.news }}
            />
          )}
        </View>
        <Text look="label" style={{ marginTop: 4 }}>
          {line}
        </Text>
        {below != null && (
          <Text color="soft" style={{ marginTop: 2, fontSize: 15, lineHeight: 21 }}>
            {below}
          </Text>
        )}
      </View>
    </Pressable>
  )
}
