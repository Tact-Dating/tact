import { useAtomValue } from "@effect/atom-react"
import {
  type ChatDate,
  ChatId,
  type ChatSummary,
  hasWithdrawn,
  MAX_MESSAGE_LENGTH,
  type Message,
} from "@tact/api"
import { Effect, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Redirect, useLocalSearchParams, useRouter } from "expo-router"
import { type ComponentRef, type RefObject, useCallback, useEffect, useRef, useState } from "react"
import { FlatList, KeyboardAvoidingView, Platform, Pressable, TextInput, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { chatsAtom } from "../../api.ts"
import { AddMenu } from "../../chat/AddMenu.tsx"
import { liveChatAtom, threadAtom } from "../../chat/atoms.ts"
import { Bubble } from "../../chat/Bubble.tsx"
import { ChatHeader } from "../../chat/ChatHeader.tsx"
import { GoodbyeSheet, SaidGoodbye } from "../../chat/Goodbye.tsx"
import { LastCall } from "../../chat/LastCall.tsx"
import type { LiveChat } from "../../chat/liveChat.ts"
import { PendingPhotoBubble, PhotoBubble } from "../../chat/PhotoBubble.tsx"
import { TakePhoto } from "../../chat/TakePhoto.tsx"
import { isLastCall, keeping, type PendingMessage, type Thread } from "../../chat/thread.ts"
import { limitNote, timeLeft } from "../../chat/timeLeft.ts"
import { type DateActions, DateCard } from "../../dates/DateCard.tsx"
import { isShown, placeOf } from "../../dates/place.ts"
import { useChatDates } from "../../dates/useChatDates.tsx"
import { sessionAtom } from "../../session.ts"
import { useTexts } from "../../texts/useTexts.ts"
import { LinkButton, MainButton } from "../../ui/Button.tsx"
import { Plus, SendArrow, ShieldButton } from "../../ui/icons.tsx"
import { Portrait } from "../../ui/Portrait.tsx"
import { Text } from "../../ui/Text.tsx"
import { colors, fonts } from "../../ui/theme.ts"
import { useNow } from "../../useNow.ts"
import { useOnReturn } from "../../useOnReturn.ts"

const isChatId = Schema.is(ChatId)

export default function ChatRoute() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const session = useAtomValue(sessionAtom)
  if (session === null || hasWithdrawn(session.me) || !isChatId(id)) return <Redirect href="/" />
  // The server refuses the connection, so there is nothing to show.
  return session.me.faceCheck.state === "passed" ? <Chat id={id} /> : <Closed />
}

function Chat({ id }: { id: ChatId }) {
  const texts = useTexts()
  const insets = useSafeAreaInsets()
  const router = useRouter()
  const thread = useAtomValue(threadAtom(id))
  const now = useNow(thread.status?.endsAt)
  const connected = useAtomValue(liveChatAtom(id))
  const live = AsyncResult.isSuccess(connected) ? connected.value : null
  useOnReturn(useCallback(() => live && Effect.runFork(live.reconnect), [live]))

  const field = useRef<ComponentRef<typeof TextInput>>(null)
  const [answering, setAnswering] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [taking, setTaking] = useState(false)
  const [adding, setAdding] = useState(false)

  const chats = AsyncResult.getOrElse(useAtomValue(chatsAtom), (): ReadonlyArray<ChatSummary> => [])
  const photo = chats.find((chat) => chat.id === id)?.photo

  const sayGoodbye = useCallback(() => setLeaving(true), [])
  const dates = useChatDates({ id, thread, live, photo, onGoodbye: sayGoodbye })

  const goBack = () => (router.canGoBack() ? router.back() : router.replace("/chats"))

  // Their own goodbye went through.
  const hasLeft = thread.phase === "ended" && thread.leaving !== null
  useEffect(() => {
    if (hasLeft) router.dismissTo("/chats")
  }, [hasLeft, router])
  if (hasLeft) return null

  if (thread.phase === "goodbye" && thread.goodbye !== null) {
    return (
      <SaidGoodbye
        name={thread.peer?.name ?? ""}
        line={thread.goodbye}
        onClose={() => router.dismissTo("/")}
      />
    )
  }

  if (thread.phase === "ended") {
    return (
      <View style={{ flex: 1, justifyContent: "center", padding: 24, gap: 14 }}>
        <Text look="title">{texts.chat.goneTitle}</Text>
        <Text color={colors.soft}>{texts.chat.goneText}</Text>
        <MainButton label={texts.chat.back} onPress={goBack} style={{ marginTop: 10 }} />
      </View>
    )
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      style={{ flex: 1, paddingTop: insets.top }}
    >
      <ChatHeader
        picture={<Portrait size={44} photo={photo} />}
        name={thread.peer?.name ?? " "}
        line={
          thread.phase === "connecting"
            ? texts.chat.connecting
            : dates.ahead && thread.status?.endsAt !== null
              ? texts.dates.openUntil
              : timeLeft(thread.status?.endsAt ?? null, now, texts)
        }
        end={
          thread.peer !== null && (
            <ShieldButton label={texts.lastCall.goodbye} onPress={() => setLeaving(true)} />
          )
        }
        onBack={goBack}
      />
      <Messages thread={thread} live={live} dates={dates.actions} />
      <View style={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 12 }}>
        {dates.notice}
        {dates.notice === null && isLastCall(thread, now) && !answering && (
          <LastCall
            left={(thread.status?.endsAt ?? now) - now}
            onGoodbye={() => setLeaving(true)}
            onAnswer={() => {
              setAnswering(true)
              field.current?.focus()
            }}
          />
        )}
        {thread.status?.paused ? (
          <Text
            color={colors.soft}
            accessibilityLiveRegion="polite"
            style={{ textAlign: "center", paddingVertical: 14 }}
          >
            {texts.chat.paused}
          </Text>
        ) : dates.ahead ? (
          <View style={{ minHeight: 12 }} />
        ) : (
          <Keep thread={thread} onKeep={(keep) => live && Effect.runFork(live.setKeep(keep))} />
        )}
        {thread.limitedUntil !== null && <LimitNote until={thread.limitedUntil} />}
        <Composer
          field={field}
          blocked={thread.limitedUntil !== null || thread.status?.paused === true}
          onSend={(text) => live && Effect.runFork(live.send(text))}
          onAdd={() => setAdding(true)}
        />
      </View>
      {dates.over}
      {adding && (
        <AddMenu
          hasDate={dates.ahead}
          onPhoto={() => {
            setAdding(false)
            setTaking(true)
          }}
          onDate={() => {
            setAdding(false)
            dates.openDate()
          }}
          onClose={() => setAdding(false)}
        />
      )}
      {taking && (
        <TakePhoto
          onSend={(photo) => live && Effect.runFork(live.sendPhoto(photo))}
          onClose={() => setTaking(false)}
        />
      )}
      {leaving && (
        <GoodbyeSheet
          name={thread.peer?.name ?? ""}
          sending={thread.leaving !== null}
          onSend={(line) => live && Effect.runFork(live.leave(line))}
          onClose={() => setLeaving(false)}
        />
      )}
    </KeyboardAvoidingView>
  )
}

function Closed() {
  const texts = useTexts()
  const router = useRouter()
  return (
    <View style={{ flex: 1, justifyContent: "center", padding: 24, gap: 14 }}>
      <Text look="title" accessibilityRole="header">
        {texts.face.closed.title}
      </Text>
      <Text color={colors.soft}>{texts.face.closed.hint}</Text>
      <MainButton
        label={texts.face.startShort}
        onPress={() => router.push("/face-check")}
        style={{ marginTop: 10 }}
      />
      <LinkButton
        label={texts.chat.back}
        onPress={() => (router.canGoBack() ? router.back() : router.replace("/chats"))}
        style={{ alignSelf: "center" }}
      />
    </View>
  )
}

type Listed =
  | (PendingMessage & { readonly isPending: true })
  | (Message & { readonly isPending: false })
  | { readonly id: string; readonly date: ChatDate }

function Messages({
  thread,
  live,
  dates,
}: {
  thread: Thread
  live: LiveChat | null
  dates: DateActions
}) {
  const now = useNow()
  const date = thread.status?.date ?? null
  const newestFirst: Array<Listed> = [
    ...thread.pending.map((message) => ({ ...message, isPending: true as const })).reverse(),
    ...thread.messages.map((message) => ({ ...message, isPending: false as const })).reverse(),
  ]
  if (isShown(date, now)) {
    // The list goes from the newest to the oldest, and starts with what is still on its way.
    const above = placeOf(date, thread.messages)
    const at = date.state === "asked" ? 0 : newestFirst.length - above
    newestFirst.splice(at, 0, { id: date.id, date })
  }
  return (
    <FlatList
      inverted
      data={newestFirst}
      keyExtractor={(message) => message.id}
      contentContainerStyle={{ gap: 10, paddingHorizontal: 16, paddingVertical: 12 }}
      renderItem={({ item }) => {
        if ("date" in item) {
          return (
            <DateCard
              date={item.date}
              me={thread.me}
              name={thread.peer?.name ?? ""}
              connected={thread.phase === "open"}
              {...dates}
            />
          )
        }
        const mine = item.isPending || item.from === thread.me
        if (item.photo === null) {
          return (
            <Bubble mine={mine} sent={!item.isPending}>
              {item.text}
            </Bubble>
          )
        }
        if (!item.isPending) return <PhotoBubble photo={item.photo} mine={mine} />
        return (
          <PendingPhotoBubble
            photo={item.photo}
            onRetry={() => live && Effect.runFork(live.retryPhoto(item.id))}
            onDrop={() => live && Effect.runFork(live.dropPhoto(item.id))}
          />
        )
      }}
    />
  )
}

function Keep({ thread, onKeep }: { thread: Thread; onKeep: (keep: boolean) => void }) {
  const texts = useTexts()
  if (thread.phase !== "open") return <View style={{ minHeight: 44 }} />
  const who = keeping(thread)
  if (who === "both") return <View style={{ minHeight: 44 }} />
  const label = {
    nobody: texts.chat.keep,
    me: texts.chat.undoKeep,
    them: texts.chat.theyKeep(thread.peer?.name ?? ""),
  }[who]
  return (
    <LinkButton
      label={label}
      onPress={() => onKeep(who !== "me")}
      style={{ alignSelf: "center" }}
    />
  )
}

/** Reads the time when it appears. The screen's own time can be seconds old. */
function LimitNote({ until }: { until: number }) {
  const texts = useTexts()
  const now = useNow()
  return (
    <Text
      look="small"
      color={colors.soft}
      accessibilityLiveRegion="polite"
      style={{ textAlign: "center", paddingBottom: 8 }}
    >
      {limitNote(until, now, texts)}
    </Text>
  )
}

/** While blocked, typing still works and the text stays. */
function Composer({
  field,
  blocked,
  onSend,
  onAdd,
}: {
  field: RefObject<ComponentRef<typeof TextInput> | null>
  blocked: boolean
  onSend: (text: string) => void
  onAdd: () => void
}) {
  const texts = useTexts()
  const [draft, setDraft] = useState("")
  const text = draft.trim()
  const canSend = text !== "" && !blocked
  const send = () => {
    if (!canSend) return
    onSend(text)
    setDraft("")
  }
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={texts.addMenu.open}
        disabled={blocked}
        onPress={onAdd}
        style={({ pressed }) => ({
          width: 40,
          height: 48,
          alignItems: "center",
          justifyContent: "center",
          opacity: pressed || blocked ? 0.5 : 1,
        })}
      >
        <Plus color={colors.text} />
      </Pressable>
      <TextInput
        ref={field}
        accessibilityLabel={texts.chat.message}
        placeholder={texts.chat.message}
        placeholderTextColor={colors.quiet}
        selectionColor={colors.gold}
        keyboardAppearance="dark"
        value={draft}
        onChangeText={setDraft}
        maxLength={MAX_MESSAGE_LENGTH}
        // In a browser Enter only sends from a one-line field.
        multiline={Platform.OS !== "web"}
        submitBehavior="submit"
        returnKeyType="send"
        onSubmitEditing={send}
        style={{
          flex: 1,
          minWidth: 0,
          minHeight: 48,
          maxHeight: 140,
          paddingHorizontal: 18,
          paddingVertical: 12,
          borderRadius: 24,
          backgroundColor: colors.bubble,
          fontFamily: fonts.text,
          fontSize: 16,
          color: colors.text,
        }}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={texts.chat.send}
        disabled={!canSend}
        onPress={send}
        style={({ pressed }) => ({
          width: 48,
          height: 48,
          borderRadius: 24,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: canSend ? colors.white : colors.off,
          opacity: pressed ? 0.7 : 1,
        })}
      >
        <SendArrow color={canSend ? colors.onWhite : colors.onOff} />
      </Pressable>
    </View>
  )
}
