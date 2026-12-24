import { useAtomValue } from "@effect/atom-react"
import type { ChatDate, Message, MessageId } from "@tact/api"
import { Effect } from "effect"
import { useState } from "react"
import { FlatList, type FlatListProps, View } from "react-native"
import { type DateActions, DateCard } from "../dates/DateCard.tsx"
import { isShown, placeOf } from "../dates/place.ts"
import { SERVER_URL } from "../server.ts"
import { useTexts } from "../texts/useTexts.ts"
import { useReducedMotion } from "../ui/useReducedMotion.ts"
import { useNow } from "../useNow.ts"
import { Arriving } from "./Arriving.tsx"
import { sentAtom } from "./atoms.ts"
import { Bubble } from "./Bubble.tsx"
import { CircleBubble } from "./CircleBubble.tsx"
import type { LiveChat } from "./liveChat.ts"
import { NotSent } from "./NotSent.tsx"
import { PendingPhoto, PhotoBubble } from "./PhotoBubble.tsx"
import type { PendingMessage, Thread } from "./thread.ts"
import { VoiceBubble } from "./VoiceBubble.tsx"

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
  isNew,
  ...hearing
}: {
  thread: Thread
  live: LiveChat | null
  dates: DateActions
  /** Whether a message or a date came while the chat was open. */
  isNew: (id: string) => boolean
} & Hearing) {
  const fades = useReducedMotion()
  const now = useNow()
  const [visible, setVisible] = useState<ReadonlySet<string>>(new Set())
  // A list never takes another function for this.
  const [onViewableItemsChanged] = useState(
    () =>
      ({ viewableItems }: Viewable) =>
        setVisible(new Set(viewableItems.map(({ key }) => key))),
  )
  const newestFirst: Array<Listed> = [
    ...thread.pending.map((message) => ({ ...message, isPending: true as const })).reverse(),
    ...thread.messages.map((message) => ({ ...message, isPending: false as const })).reverse(),
  ]
  const date = thread.status?.date ?? null
  if (isShown(date, now)) {
    // The list goes from the newest to the oldest, and starts with what is still on its way.
    const at = date.state === "asked" ? 0 : newestFirst.length - placeOf(date, thread.messages)
    newestFirst.splice(at, 0, { id: date.id, date })
  }
  const rowOf = (item: Listed) => {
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
    const shared = {
      visible: visible.has(item.id),
      playing: hearing.playing === item.id,
      onPlay: (play: boolean) => hearing.onPlaying(play ? item.id : null),
    }
    if (item.isPending) return <Pending message={item} live={live} {...shared} />
    const mine = item.from === thread.me
    if (item.photo !== null) return <PhotoBubble photo={item.photo} mine={mine} />
    if (item.clip === null) return <Bubble mine={mine}>{item.text}</Bubble>
    const uri = `${SERVER_URL}${item.clip.path}`
    return item.clip.kind === "voice" ? (
      <VoiceBubble {...item.clip} {...shared} uri={uri} mine={mine} />
    ) : (
      <CircleBubble {...item.clip} {...shared} uri={uri} mine={mine} />
    )
  }
  return (
    <FlatList
      inverted
      data={newestFirst}
      extraData={[visible, hearing.playing]}
      keyExtractor={(message) => message.id}
      onViewableItemsChanged={onViewableItemsChanged}
      contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 2 }}
      renderItem={({ item }) => (
        <Arriving isNew={isNew(item.id)} fades={fades}>
          {rowOf(item)}
        </Arriving>
      )}
    />
  )
}
function Pending({
  message: { id, text, file, trouble },
  live,
  ...shared
}: {
  message: PendingMessage
  live: LiveChat | null
  visible: boolean
  playing: boolean
  onPlay: (play: boolean) => void
}) {
  const texts = useTexts()
  const part = useAtomValue(sentAtom(id))
  const sent = trouble === null ? part : null
  if (file === null) {
    return (
      <Bubble mine sent={false}>
        {text}
      </Bubble>
    )
  }
  const own = { ...shared, mine: true }
  return (
    <View>
      {file.kind === "photo" ? (
        <PendingPhoto photo={file} sent={sent} />
      ) : file.kind === "voice" ? (
        <VoiceBubble {...file} {...own} sent={false} words={null} />
      ) : (
        <CircleBubble {...file} {...own} blur={null} sent={sent} />
      )}
      {trouble !== null && (
        <NotSent
          trouble={trouble}
          problems={file.kind === "photo" ? texts.chatPhoto.problems : texts.clips.problems}
          onRetry={() => live && Effect.runFork(live.retryFile(id))}
          onDrop={() => live && Effect.runFork(live.dropFile(id))}
        />
      )}
    </View>
  )
}
