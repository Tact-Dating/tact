import { useAtomMount, useAtomSet, useAtomValue } from "@effect/atom-react"
import { ChatId, hasWithdrawn, type MessageId, type UserId } from "@tact/api"
import { Effect, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Redirect, useLocalSearchParams, useRouter } from "expo-router"
import { type ComponentRef, useCallback, useEffect, useRef, useState } from "react"
import { KeyboardAvoidingView, Platform, StyleSheet, type TextInput, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { notifyAtom, personAtom, profileAtom, startedChatsAtom } from "../../api.ts"
import { AddMenu } from "../../chat/AddMenu.tsx"
import {
  liveChatAtom,
  rememberedAtom,
  threadAtom,
  useRemember,
  useShown,
} from "../../chat/atoms.ts"
import { Beginning } from "../../chat/Beginning.tsx"
import { ChatHeader } from "../../chat/ChatHeader.tsx"
import { ChatNotice } from "../../chat/ChatNotice.tsx"
import { ChatShapes } from "../../chat/ChatShapes.tsx"
import { CircleWindow } from "../../chat/CircleWindow.tsx"
import { Composer } from "../../chat/Composer.tsx"
import { contactToAskAbout } from "../../chat/contact.ts"
import { Deeper } from "../../chat/Deeper.tsx"
import { SaidGoodbye, SayGoodbye } from "../../chat/Goodbye.tsx"
import { LastCall } from "../../chat/LastCall.tsx"
import { Messages } from "../../chat/Messages.tsx"
import { withoutMissed } from "../../chat/remembered.ts"
import { waitsAbout } from "../../chat/said.ts"
import { TakePhoto } from "../../chat/TakePhoto.tsx"
import {
  isLastCall,
  isWaiting,
  keeping,
  LAST_CALL,
  silenceSoFar,
  type Thread,
} from "../../chat/thread.ts"
import { isOnHold, limitNote, openUntil, untilText } from "../../chat/timeLeft.ts"
import { keepFile } from "../../chat/unsentFiles.ts"
import { useChats } from "../../chat/useChats.ts"
import { useDeeper } from "../../chat/useDeeper.ts"
import { useNewRows } from "../../chat/useNewRows.ts"
import { useRecorder } from "../../chat/useRecorder.ts"
import { timeText } from "../../dates/days.ts"
import { useChatDates } from "../../dates/useChatDates.tsx"
import { inboxAtom } from "../../inbox/atoms.ts"
import { AskNote } from "../../notifications/AskNote.tsx"
import { NOTIFIES } from "../../notifications/phone.ts"
import { usePermission } from "../../notifications/usePermission.ts"
import { WaitsNote } from "../../offline/Notes.tsx"
import { useSendBehind } from "../../offline/outbox.ts"
import { useAway } from "../../offline/useReach.ts"
import { nothing } from "../../profile/shared.ts"
import { SafetySheet } from "../../safety/SafetySheet.tsx"
import { useLeaving } from "../../safety/useLeaving.ts"
import { sessionAtom } from "../../session.ts"
import { useShownName, useTexts } from "../../texts/useTexts.ts"
import { Appear } from "../../ui/Appear.tsx"
import { BottomLink, LinkButton, MainButton } from "../../ui/Button.tsx"
import { ShieldButton } from "../../ui/icons.tsx"
import { Loads } from "../../ui/Loads.tsx"
import { RoundPhoto } from "../../ui/Person.tsx"
import { Screen } from "../../ui/Screen.tsx"
import { useLasting } from "../../ui/shapes.ts"
import { On } from "../../ui/surface.tsx"
import { Text } from "../../ui/Text.tsx"
import { surfaces } from "../../ui/theme.ts"
import { type Loaded, useLoaded } from "../../useLoaded.ts"
import { useNow } from "../../useNow.ts"
import { useOnReturn } from "../../useOnReturn.ts"
import { wordListsAtom } from "../../wordLists.ts"

/** In milliseconds. */
const CONNECTS_WITHIN = 2000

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
  const shown = useShownName()
  const insets = useSafeAreaInsets()
  const router = useRouter()
  const away = useAway()
  const lists = useAtomValue(wordListsAtom)
  const newest = useAtomValue(threadAtom(id))
  useRemember(id)
  // The list of chats knows who this is before the chat is open.
  const started = useAtomValue(startedChatsAtom)
  const { value: chats = [] } = useChats()
  const inList = [...chats, ...started].find((chat) => chat.id === id)

  // After their own goodbye, a block or a report the chat is over, and this screen slides away
  // with everything that was on it.
  const inbox = useAtomValue(inboxAtom)
  const goes = inbox.left.has(id)
  const [last, setLast] = useState({ thread: newest, listed: inList })
  if (!goes && (last.thread !== newest || last.listed !== inList)) {
    setLast({ thread: newest, listed: inList })
  }
  const { thread, listed } = goes ? last : { thread: newest, listed: inList }

  const now = useNow(thread.status?.endsAt)
  const connected = useAtomValue(liveChatAtom(id))
  // A chat connects each time it opens. That is worth a word only when it takes long.
  const lost = useLasting(newest.phase === "connecting", CONNECTS_WITHIN)
  const live = AsyncResult.isSuccess(connected) ? connected.value : null
  useShown(id, live)
  useOnReturn(useCallback(() => live && Effect.runFork(live.reconnect), [live]))

  const field = useRef<ComponentRef<typeof TextInput>>(null)
  const [answering, setAnswering] = useState(false)
  const [typing, setTyping] = useState(false)
  /** How high everything under the messages is. */
  const [footer, setFooter] = useState(0)
  const question = useDeeper(thread, texts)
  const [leaving, setLeaving] = useState(false)
  const [choosing, setChoosing] = useState(false)
  const { block } = useLeaving()
  const send = useSendBehind()
  const [taking, setTaking] = useState(false)
  const [adding, setAdding] = useState(false)
  /** The one message that can be heard right now. */
  const [playing, setPlaying] = useState<MessageId | null>(null)
  const isNewRow = useNewRows(thread)
  const news = inbox.news.get(id)
  const begun = started.find((chat) => chat.id === id)?.silence
  const quiet = silenceSoFar(thread, news, begun, now)
  const quietUntil = useAtomValue(sessionAtom)?.me.quietUntil ?? null
  const blocked = live === null || quiet !== null || thread.limitedUntil !== null
  const recorder = useRecorder({
    canSend: !blocked,
    onClip: (clip) => live && Effect.runFork(live.sendFile(keepFile(clip))),
  })
  const filming = recorder.recording?.kind === "circle" ? recorder.recording : null

  const { ask: askToNotify, may: mayAskToNotify } = useAskToNotify()
  const { value: profile } = useLoaded(profileAtom)
  const photo = listed?.photo
  const peer = thread.peer ?? listed?.peer
  const name = peer && shown(peer.name)
  const peerId = thread.peer?.id ?? listed?.peer.id
  const endsAt = [thread.status, news, listed].find((each) => each != null)?.endsAt
  /** The list knows before the chat is open that nobody has written anything. */
  const isEmpty = news?.isNew === true && news.unread === 0 && news.date === null
  /** Nothing of the chat itself has arrived yet. */
  const opening = thread.me === null && !isEmpty && thread.pending.length === 0
  const sayGoodbye = useCallback(() => setLeaving(true), [])
  const dates = useChatDates({
    id,
    thread,
    live,
    photo,
    onGoodbye: sayGoodbye,
    onWrong: () => setChoosing(true),
  })

  // The list told them that a message didn't arrive. After this it has nothing to add.
  const setRemembered = useAtomSet(rememberedAtom)
  const [wasMissed] = useState(newest.phase === "ended")
  useEffect(() => {
    if (wasMissed) return () => setRemembered((all) => withoutMissed(all, id))
  }, [wasMissed, setRemembered, id])

  const goBack = () => (router.canGoBack() ? router.back() : router.replace("/chats"))

  useEffect(() => {
    if (goes) router.dismissTo("/chats")
  }, [goes, router])

  const reportIt = () =>
    router.push({ pathname: "/report/[id]", params: { id: peerId ?? "", over: "yes" } })

  if (thread.phase === "goodbye" && thread.goodbye !== null) {
    return (
      <SaidGoodbye
        name={name ?? ""}
        line={thread.goodbye}
        date={thread.said.length === 0 ? thread.left : null}
        onMissed={(id) => live && Effect.runFork(live.aboutDate({ _tag: "TheyDidNotCome", id }))}
        onReport={reportIt}
        onClose={() => {
          if (live !== null) Effect.runFork(live.closeGoodbye)
          router.dismissTo("/")
        }}
      />
    )
  }

  // Without a connection, nobody can say more than that its time is over.
  const isTooLate =
    thread.phase === "connecting" && away !== null && endsAt != null && endsAt <= now
  if (thread.phase === "ended" || isTooLate) {
    return (
      <Screen surface="night" scene="night" topHeight={360}>
        <View style={{ gap: 14 }}>
          <Text look="title" accessibilityRole="header">
            {texts.chat.goneTitle}
          </Text>
          <Text look="lead" color="soft">
            {texts.chat.goneText}
          </Text>
        </View>
        <View style={{ gap: 8 }}>
          <MainButton label={texts.chat.back} onPress={goBack} />
          {peerId !== undefined && <BottomLink label={texts.report.open} onPress={reportIt} />}
        </View>
      </Screen>
    )
  }

  const messages: Loaded<Thread> = {
    value: opening ? undefined : thread,
    failed: opening && away !== null,
    again: () => live && Effect.runFork(live.reconnect),
  }
  const lastCall = dates.notice === null && isLastCall(thread, now)
  const isHeldUp = away !== null && thread.phase === "connecting" && thread.pending.length > 0
  const end = thread.status?.endsAt ?? null
  const mayMiss =
    isHeldUp && !thread.status?.paused && end !== null && end - now <= LAST_CALL && !dates.ahead
  // Next to the keyboard there is no room for either of the two, and the round window needs it.
  const hasRoom = !lastCall && !mayMiss && dates.notice === null && !typing && filming === null
  const asksToNotify =
    hasRoom && mayAskToNotify && quiet === null && name !== undefined && isWaiting(thread)
  return (
    <On surface="white">
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{
          flex: 1,
          backgroundColor: surfaces.white.ground,
          pointerEvents: goes ? "none" : "auto",
        }}
      >
        {peerId !== undefined && <KeepPerson id={peerId} />}
        <View style={{ flex: 1 }}>
          <ChatHeader
            picture={<RoundPhoto size={50} photo={photo} loading={name === undefined} />}
            name={name}
            onPerson={
              peerId === undefined || quiet === "paused"
                ? undefined
                : () => router.push({ pathname: "/person/[id]", params: { id: peerId } })
            }
            line={
              endsAt === undefined
                ? away === null
                  ? texts.chat.connecting
                  : away === "down"
                    ? texts.offline.down
                    : texts.offline.title
                : lost && away === null
                  ? texts.chat.connecting
                  : thread.status?.paused && isOnHold(thread.status.endsAt, now)
                    ? texts.chats.paused
                    : dates.ahead && thread.status?.endsAt !== null
                      ? texts.dates.openUntil
                      : openUntil(endsAt, now, texts)
            }
            end={
              thread.peer !== null && (
                <View style={{ marginRight: -6 }}>
                  <ShieldButton label={texts.safety.open} onPress={() => setChoosing(true)} />
                </View>
              )
            }
            onBack={goBack}
          />
          <Loads
            loaded={messages}
            shapes={<ChatShapes />}
            style={{ flex: 1 }}
            shapesStyle={{
              flex: 1,
              justifyContent: "flex-end",
              overflow: "hidden",
              paddingHorizontal: 16,
              paddingVertical: 12,
            }}
          >
            {(thread) => (
              <Messages
                thread={thread}
                isNew={isNewRow}
                live={live}
                dates={dates.actions}
                onWrong={() => setChoosing(true)}
                playing={playing}
                onPlaying={setPlaying}
                beginning={listed && <Beginning chat={listed} own={profile?.details ?? nothing} />}
              />
            )}
          </Loads>
          {filming !== null && (
            // Down to the end of the screen, behind the recording bar.
            <Appear style={[StyleSheet.absoluteFill, { bottom: -footer }]}>
              <CircleWindow below={footer} recording={filming} source={recorder.source} />
            </Appear>
          )}
        </View>
        <View
          onLayout={({ nativeEvent }) => setFooter(nativeEvent.layout.height)}
          style={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 12 }}
        >
          {filming === null && dates.notice}
          {mayMiss && away !== null && !typing && filming === null && (
            <ChatNotice
              clock
              title={texts.offline.endsAt(timeText(end))}
              text={texts.offline.endsText[away](name ?? "")}
            />
          )}
          {lastCall && !answering && filming === null && (
            <LastCall
              left={(thread.status?.endsAt ?? now) - now}
              onGoodbye={() => setLeaving(true)}
              onAnswer={() => {
                setAnswering(true)
                field.current?.focus()
              }}
            />
          )}
          {asksToNotify && <AskNote name={name} onContinue={askToNotify} />}
          {question !== null && hasRoom && !asksToNotify && (
            <Deeper
              question={question}
              name={name ?? ""}
              onAsk={() => live && Effect.runFork(live.send(question))}
            />
          )}
          {quiet === "unknown" ? (
            <View style={{ minHeight: 44 }} />
          ) : quiet !== null ? (
            <Text
              color="soft"
              accessibilityLiveRegion="polite"
              style={{ textAlign: "center", paddingVertical: 10 }}
            >
              {quiet !== "paused"
                ? texts.chat.waits(name ?? "")
                : quietUntil !== null && quietUntil > now
                  ? texts.missed.writeAgain(untilText(quietUntil, now, texts))
                  : texts.chat.paused}
            </Text>
          ) : thread.limitedUntil !== null ? (
            <LimitNote until={thread.limitedUntil} />
          ) : dates.ahead ? (
            <View style={{ minHeight: 12 }} />
          ) : recorder.recording !== null ? (
            // Nothing else to press while they record, and nothing moves.
            <View style={{ minHeight: 44 }} />
          ) : (
            <Keep
              thread={thread}
              lost={lost && away === null}
              waits={away !== null && waitsAbout(thread, "keep")}
              onKeep={(keep) => live && Effect.runFork(live.setKeep(keep))}
            />
          )}
          <Composer
            field={field}
            recorder={{
              ...recorder,
              begin: (kind, free) => {
                setPlaying(null)
                recorder.begin(kind, free)
              },
            }}
            blocked={blocked}
            name={name}
            contactIn={(text) => contactToAskAbout(text, newest, lists)}
            onSend={(text) => live && Effect.runFork(live.send(text))}
            onAdd={() => setAdding(true)}
            onTyping={setTyping}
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
        {choosing && !goes && thread.peer !== null && (
          <SafetySheet
            chatWith={shown(thread.peer.name)}
            onGoodbye={() => {
              setChoosing(false)
              setLeaving(true)
            }}
            onBlock={() => thread.peer !== null && block(thread.peer.id)}
            onReport={() => {
              setChoosing(false)
              router.push({ pathname: "/report/[id]", params: { id: thread.peer?.id ?? "" } })
            }}
            onClose={() => setChoosing(false)}
          />
        )}
        {taking && (
          <TakePhoto
            onSend={(photo) => live && Effect.runFork(live.sendFile(keepFile(photo)))}
            onClose={() => setTaking(false)}
          />
        )}
        {leaving && !goes && (
          <SayGoodbye
            name={name ?? ""}
            cancels={dates.cancels}
            onSend={(goodbye) => void send({ _tag: "Goodbye", chat: id, ...goodbye })}
            onClose={() => setLeaving(false)}
          />
        )}
      </KeyboardAvoidingView>
    </On>
  )
}

/** Only while the phone would still ask, and someone wants to hear about messages at all. */
const useAskToNotify = NOTIFIES
  ? () => {
      const { ask, permission } = usePermission()
      const { value: notify } = useLoaded(notifyAtom)
      return {
        ask,
        may: permission === "undecided" && notify !== undefined && notify !== "nothing",
      }
    }
  : () => ({ ask: () => {}, may: false })

/** Loads the profile behind the name at the top, so that it opens complete. */
function KeepPerson({ id }: { id: UserId }) {
  useAtomMount(personAtom(id))
  return null
}

function Closed() {
  const texts = useTexts()
  const router = useRouter()
  return (
    <Screen scene="window">
      <View style={{ gap: 14 }}>
        <Text look="title" accessibilityRole="header">
          {texts.face.closed.title}
        </Text>
        <Text look="lead" color="soft">
          {texts.face.closed.hint}
        </Text>
      </View>
      <View style={{ gap: 8 }}>
        <MainButton label={texts.face.startShort} onPress={() => router.push("/face-check")} />
        <BottomLink
          label={texts.chat.back}
          onPress={() => (router.canGoBack() ? router.back() : router.replace("/chats"))}
        />
      </View>
    </Screen>
  )
}

function Keep({
  thread,
  lost,
  waits,
  onKeep,
}: {
  thread: Thread
  lost: boolean
  /** The server doesn't know about it yet. */
  waits: boolean
  onKeep: (keep: boolean) => void
}) {
  const texts = useTexts()
  const shown = useShownName()
  if (thread.status === null || lost) return <View style={{ minHeight: 44 }} />
  const who = keeping(thread)
  if (who === "both") return <View style={{ minHeight: 44 }} />
  const label = {
    nobody: texts.chat.keep,
    me: texts.chat.undoKeep,
    them: texts.chat.theyKeep(shown(thread.peer?.name ?? "")),
  }[who]
  return (
    <Appear>
      <LinkButton
        label={label}
        onPress={() => onKeep(who !== "me")}
        style={{ alignSelf: "center" }}
      />
      {waits && <WaitsNote style={{ alignSelf: "center", marginBottom: 8 }} />}
    </Appear>
  )
}

/**
 * Stands in place of the line about keeping the chat, so that nothing moves. Reads the
 * time when it appears. The screen's own time can be seconds old.
 */
function LimitNote({ until }: { until: number }) {
  const texts = useTexts()
  const now = useNow()
  return (
    <View style={{ minHeight: 44, justifyContent: "center" }}>
      <Text
        look="small"
        color="soft"
        accessibilityLiveRegion="polite"
        style={{ textAlign: "center" }}
      >
        {limitNote(until, now, texts)}
      </Text>
    </View>
  )
}
