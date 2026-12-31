import { useAtom, useAtomValue } from "@effect/atom-react"
import { type ChatDate, linksIn, type Message, type MessageId } from "@tact/api"
import { Effect } from "effect"
import { type ComponentRef, type ReactElement, useCallback, useMemo, useRef, useState } from "react"
import { FlatList, type FlatListProps, View } from "react-native"
import { GestureDetector } from "react-native-gesture-handler"
import type { SharedValue } from "react-native-reanimated"
import { type DateActions, DateCard } from "../dates/DateCard.tsx"
import { DateLine, LINE_ROOM } from "../dates/DateLine.tsx"
import { isLoadedAt, isOpen, isShown, placeOf } from "../dates/place.ts"
import { useIsAway } from "../dates/useIsAway.ts"
import { WaitsNote } from "../offline/Notes.tsx"
import { useAway } from "../offline/useReach.ts"
import { SERVER_URL } from "../server.ts"
import { useShownName, useTexts } from "../texts/useTexts.ts"
import { useShapes } from "../ui/shapes.ts"
import { Text } from "../ui/Text.tsx"
import { useReducedMotion } from "../ui/useReducedMotion.ts"
import { useNow } from "../useNow.ts"
import { wordListsAtom } from "../wordLists.ts"
import { Arriving } from "./Arriving.tsx"
import { fineAtom, openedLinksAtom, sentAtom } from "./atoms.ts"
import { Bubble } from "./Bubble.tsx"
import { OlderShapes } from "./ChatShapes.tsx"
import { CircleBubble } from "./CircleBubble.tsx"
import { makeRoom } from "./circle.ts"
import { LinkSheet } from "./LinkSheet.tsx"
import type { LiveChat } from "./liveChat.ts"
import { MoneyNote } from "./MoneyNote.tsx"
import { asksForMoney } from "./money.ts"
import { NotSent } from "./NotSent.tsx"
import { PhotoBubble } from "./PhotoBubble.tsx"
import { waitsAbout } from "./said.ts"
import { breaksIn, breakText } from "./sentDay.ts"
import { TheirWords } from "./TheirWords.tsx"
import { Timed, usePull } from "./Timed.tsx"
import {
  type FileTrouble,
  type LocalFile,
  lostFiles,
  type Mark,
  markOf,
  type PendingMessage,
  type Thread,
} from "./thread.ts"
import { useBlurOfVideo, useMissingBlurs } from "./useBlurs.ts"
import { VoiceBubble } from "./VoiceBubble.tsx"

/** Later the warning is of no use anymore. In milliseconds. */
const DAY = 24 * 60 * 60 * 1000

type Viewable = Parameters<NonNullable<FlatListProps<unknown>["onViewableItemsChanged"]>>[0]

interface Hearing {
  /** The one message that can be heard right now. */
  readonly playing: MessageId | null
  readonly onPlaying: (id: MessageId | null) => void
}

type Listed =
  | (PendingMessage & { readonly isPending: true })
  | (Message & { readonly isPending: false })
  | { readonly id: string; readonly date: ChatDate }

export function Messages({
  thread,
  live,
  dates,
  onWrong,
  isNew,
  beginning,
  ...hearing
}: {
  thread: Thread
  live: LiveChat | null
  dates: DateActions
  /** They want to block or report the other person. */
  onWrong: () => void
  /** Whether a message or a date came while the chat was open. */
  isNew: (id: string) => boolean
  /** Stands above the first message. */
  beginning: ReactElement | undefined
} & Hearing) {
  const shown = useShownName()
  const texts = useTexts()
  const list = useRef<FlatList<Listed>>(null)
  /** How far it is scrolled up from the newest message. */
  const scrolled = useRef(0)
  const fades = useReducedMotion()
  const now = useNow()
  const away = useAway()
  const isLost = away !== null && isHeldUp(thread)
  const getsOlder = useShapes(thread.older === "loading")
  const [visible, setVisible] = useState<ReadonlySet<string>>(new Set())
  // A list never takes another function for this.
  const [onViewableItemsChanged] = useState(
    () =>
      ({ viewableItems }: Viewable) =>
        setVisible(new Set(viewableItems.map(({ key }) => key))),
  )
  const name = shown(thread.peer?.name ?? "")
  const [opened, setOpened] = useAtom(openedLinksAtom)
  const [fine, setFine] = useAtom(fineAtom)
  /** The message with links that they were just told about. */
  const [asked, setAsked] = useState<Message | null>(null)
  const lists = useAtomValue(wordListsAtom)
  const { me, messages } = thread
  useMissingBlurs(thread, live)
  const wantsMoney = useMemo(
    () => messages.findLast(({ from, text }) => from !== me && asksForMoney(text, lists)),
    [me, messages, lists],
  )
  const warnsAbout =
    wantsMoney !== undefined &&
    now - wantsMoney.sentAt < DAY &&
    !fine.has(wantsMoney.id) &&
    // Nobody has read it yet.
    (opened.has(wantsMoney.id) || linksIn(wantsMoney.text).length === 0)
      ? wantsMoney.id
      : null
  const newestFirst: Array<Listed> = [
    ...thread.pending.map((message) => ({ ...message, isPending: true as const })).reverse(),
    ...thread.messages.map((message) => ({ ...message, isPending: false as const })).reverse(),
  ]
  const breaks = breaksIn(thread, now)
  const { gesture, pulled } = usePull()
  const date = thread.status?.date ?? null
  // It comes with the messages around it.
  if (isShown(date, now) && isLoadedAt(date, thread)) {
    // The list goes from the newest to the oldest, and starts with what is still on its way.
    const at = newestFirst.length - placeOf(date, thread.messages)
    newestFirst.splice(at, 0, { id: date.id, date })
  }
  const { frame, card, look, isAway } = useIsAway(date?.id)
  const hasLine = isAway && date !== null && isOpen(date, now)
  const onGrow = useCallback(
    (circle: ComponentRef<typeof View>, size: number) => {
      circle.measureInWindow((_x, circleTop, _width, height) => {
        frame.current?.measureInWindow((_x, y, _width, high) => {
          // The strip of the date covers the upper end.
          const top = y + (hasLine ? LINE_ROOM : 0)
          const by = makeRoom({ top: circleTop, bottom: circleTop + height }, size, {
            top,
            bottom: y + high,
          })
          if (by === 0) return
          list.current?.scrollToOffset({
            offset: Math.max(0, scrolled.current + by),
            animated: true,
          })
        })
      })
    },
    [frame, hasLine],
  )
  const breakOf = ({ id }: Listed) => {
    const found = breaks.get(id)
    if (found === undefined) return null
    return (
      <Text
        look="small"
        color="soft"
        accessibilityRole="header"
        style={{ alignSelf: "center", marginTop: 8, marginBottom: 12 }}
      >
        {breakText(found, now, texts)}
      </Text>
    )
  }
  const rowOf = (item: Listed) => {
    if ("date" in item) {
      return (
        <View>
          <DateCard cardRef={card} date={item.date} me={thread.me} name={name} {...dates} />
          {away !== null && waitsAbout(thread, "date") && (
            <WaitsNote style={{ alignSelf: "center", marginBottom: 10 }} />
          )}
        </View>
      )
    }
    const shared = {
      visible: visible.has(item.id),
      playing: hearing.playing === item.id,
      connected: thread.phase === "open" && away === null,
      othersPlay: hearing.playing !== null && hearing.playing !== item.id,
      onGrow,
      onPlay: (play: boolean) => hearing.onPlaying(play ? item.id : null),
    }
    const mine = item.isPending || item.from === thread.me
    const mark = item.isPending || !mine ? null : markOf(item, thread.receipts)
    const timed = { at: item.isPending ? null : item.sentAt, mine, pulled }
    if (isPicture(item)) {
      return (
        <Picture message={item} mine={mine} mark={mark} live={live} pulled={pulled} {...shared} />
      )
    }
    if (item.isPending) return <Pending message={item} live={live} {...shared} />
    if (item.clip === null) {
      if (mine) {
        return (
          <Timed {...timed}>
            <Bubble mine mark={mark}>
              {item.text}
            </Bubble>
          </Timed>
        )
      }
      return (
        <View>
          <Timed {...timed}>
            <TheirWords
              text={item.text}
              isOpen={opened.has(item.id)}
              onOpen={() => setAsked(item)}
            />
          </Timed>
          {warnsAbout === item.id && (
            <MoneyNote
              name={name}
              onFine={() => setFine((all) => new Set(all).add(item.id))}
              onWrong={onWrong}
            />
          )}
        </View>
      )
    }
    const uri = `${SERVER_URL}${item.clip.path}`
    return (
      <Timed {...timed}>
        <VoiceBubble {...item.clip} {...shared} uri={uri} mine={mine} {...(mine && { mark })} />
      </Timed>
    )
  }
  return (
    <View ref={frame} collapsable={false} style={{ flex: 1 }}>
      {asked !== null && (
        <LinkSheet
          links={linksIn(asked.text)}
          name={name}
          onShow={() => {
            setOpened((all) => new Set(all).add(asked.id))
            setAsked(null)
          }}
          onWrong={() => {
            setAsked(null)
            onWrong()
          }}
          onClose={() => setAsked(null)}
        />
      )}
      {hasLine && <DateLine date={date} me={me} name={name} onOpen={dates.onOpen} />}
      {/* In a browser it still scrolls. */}
      <GestureDetector gesture={gesture} touchAction="pan-y">
        <View collapsable={false} style={{ flex: 1 }}>
          <FlatList
            ref={list}
            inverted
            onScroll={({ nativeEvent }) => {
              scrolled.current = nativeEvent.contentOffset.y
              look()
            }}
            scrollEventThrottle={16}
            onContentSizeChange={look}
            onLayout={look}
            data={newestFirst}
            extraData={[visible, hearing.playing, opened, warnsAbout, thread.receipts, breaks]}
            keyExtractor={(message) => message.id}
            onEndReached={() => live && Effect.runFork(live.loadOlder)}
            onEndReachedThreshold={1.5}
            ListHeaderComponent={
              isLost ? (
                <WaitsNote style={{ alignSelf: "flex-end", marginTop: 6, marginRight: 4 }} />
              ) : undefined
            }
            ListFooterComponent={
              getsOlder ? <OlderShapes /> : thread.older === "none" ? beginning : undefined
            }
            // While there are few messages, the beginning stands in the middle of the room above
            // them, so each new one pushes it up a little.
            ListFooterComponentStyle={{ flexGrow: 1, justifyContent: "center" }}
            onViewableItemsChanged={onViewableItemsChanged}
            contentContainerStyle={{
              flexGrow: 1,
              paddingHorizontal: 16,
              paddingTop: 12,
              // The upper end, because the list stands on its head.
              paddingBottom: hasLine ? LINE_ROOM : 2,
            }}
            renderItem={({ item }) => (
              <Arriving isNew={isNew(item.id)} fades={fades}>
                {breakOf(item)}
                {rowOf(item)}
              </Arriving>
            )}
          />
        </View>
      </GestureDetector>
    </View>
  )
}

/** Something they sent is still here, and nothing gets through. */
const isHeldUp = (thread: Thread) =>
  thread.phase === "open" ? lostFiles(thread).length > 0 : thread.pending.length > 0

type Sent = Extract<Listed, { isPending: boolean }>

interface Shared {
  readonly live: LiveChat | null
  /** Otherwise what didn't get through goes out by itself, and nobody has to do anything. */
  readonly connected: boolean
  readonly visible: boolean
  readonly playing: boolean
  readonly othersPlay: boolean
  readonly onPlay: (play: boolean) => void
  readonly onGrow: (circle: ComponentRef<typeof View>, size: number) => void
}

/** Photos and round videos, sent or on their way. */
const isPicture = (item: Sent) => {
  if (item.isPending) return item.file !== null && item.file.kind !== "voice"
  return item.photo !== null || item.clip?.kind === "circle"
}

/** One component before and after sending, so that the picture stays on the screen. */
function Picture({
  message,
  mine,
  mark,
  live,
  connected,
  pulled,
  ...shared
}: {
  message: Sent
  mine: boolean
  mark: Mark | null
  pulled: SharedValue<number>
} & Shared) {
  const part = useAtomValue(sentAtom(message.id))
  const trouble = message.isPending ? message.trouble : null
  const sentAt = message.isPending ? null : message.sentAt
  const sent = !message.isPending ? 1 : trouble === null ? part : null
  const isStuck = trouble !== null && (connected || trouble !== "unreachable")
  const file = message.isPending ? message.file : null
  const ownBlur = useBlurOfVideo(file?.kind === "circle" ? file.uri : null)
  const photo = message.isPending ? null : message.photo
  const clip = message.isPending ? null : message.clip
  return (
    <View>
      <Timed at={sentAt} mine={mine} pulled={pulled}>
        {photo !== null || file?.kind === "photo" ? (
          <PhotoBubble
            id={message.id}
            photo={photo}
            file={file?.kind === "photo" ? file : null}
            sent={sent}
            mark={mark}
            mine={mine}
          />
        ) : clip !== null ? (
          <CircleBubble
            {...clip}
            {...shared}
            uri={`${SERVER_URL}${clip.path}`}
            mark={mark}
            mine={mine}
          />
        ) : (
          file !== null && (
            <CircleBubble {...file} {...shared} blur={ownBlur} sent={sent} mine={mine} />
          )
        )}
      </Timed>
      {isStuck && <Trouble id={message.id} file={file} trouble={trouble} live={live} />}
    </View>
  )
}

/** Words and voice messages that are on their way. */
function Pending({
  message: { id, text, file, trouble },
  live,
  connected,
  ...shared
}: { message: PendingMessage } & Shared) {
  const isStuck = trouble !== null && (connected || trouble !== "unreachable")
  if (file?.kind !== "voice") {
    return (
      <Bubble mine sent={false} mark={null}>
        {text}
      </Bubble>
    )
  }
  return (
    <View>
      <VoiceBubble {...file} {...shared} mine sent={false} mark={null} words={null} />
      {isStuck && <Trouble id={id} file={file} trouble={trouble} live={live} />}
    </View>
  )
}

function Trouble({
  id,
  file,
  trouble,
  live,
}: {
  id: MessageId
  file: LocalFile | null
  trouble: FileTrouble
  live: LiveChat | null
}) {
  const texts = useTexts()
  return (
    <NotSent
      trouble={trouble}
      problems={file?.kind === "photo" ? texts.chatPhoto.problems : texts.clips.problems}
      onRetry={() => live && Effect.runFork(live.retryFile(id))}
      onAskPerson={() => live && Effect.runFork(live.askPerson(id))}
      onDrop={() => live && Effect.runFork(live.dropFile(id))}
    />
  )
}
