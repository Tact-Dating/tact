import type { MessageId } from "@tact/api"
import { Effect } from "effect"
import { useState } from "react"
import { FlatList, type FlatListProps, View } from "react-native"
import { SERVER_URL } from "../server.ts"
import { useTexts } from "../texts/useTexts.ts"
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

export function Messages({
  thread,
  live,
  ...hearing
}: { thread: Thread; live: LiveChat | null } & Hearing) {
  const [visible, setVisible] = useState<ReadonlySet<string>>(new Set())
  // A list never takes another function for this.
  const [onViewableItemsChanged] = useState(
    () =>
      ({ viewableItems }: Viewable) =>
        setVisible(new Set(viewableItems.map(({ key }) => key))),
  )
  const newestFirst = [
    ...thread.pending.map((message) => ({ ...message, isPending: true as const })).reverse(),
    ...thread.messages.map((message) => ({ ...message, isPending: false as const })).reverse(),
  ]
  return (
    <FlatList
      inverted
      data={newestFirst}
      extraData={[visible, hearing.playing]}
      keyExtractor={(message) => message.id}
      onViewableItemsChanged={onViewableItemsChanged}
      contentContainerStyle={{ gap: 10, paddingHorizontal: 16, paddingVertical: 12 }}
      renderItem={({ item }) => {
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
      }}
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
  if (file === null) {
    return (
      <Bubble mine sent={false}>
        {text}
      </Bubble>
    )
  }
  const own = { ...shared, mine: true, sent: false }
  return (
    <View>
      {file.kind === "photo" ? (
        <PendingPhoto photo={file} />
      ) : file.kind === "voice" ? (
        <VoiceBubble {...file} {...own} words={null} />
      ) : (
        <CircleBubble {...file} {...own} />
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
