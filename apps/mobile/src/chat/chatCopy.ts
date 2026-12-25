import {
  ChatId,
  ChatNews,
  ChatStatus,
  ChatSummary,
  DateOutcome,
  Message,
  MessageId,
  Person,
  UserId,
} from "@tact/api"
import { Option, Schema } from "effect"
import { emptyInbox, type Inbox, isListed } from "../inbox/news.ts"
import { type Remembered, startOf } from "./remembered.ts"
import { emptyThread } from "./thread.ts"

/** The chats as the phone keeps them while the app is closed. */
export const ChatCopy = Schema.Struct({
  /** Whose chats these are. */
  person: UserId,
  chats: Schema.Array(ChatSummary),
  news: Schema.Array(ChatNews),
  threads: Schema.Array(
    Schema.Struct({
      id: ChatId,
      me: Schema.NullOr(UserId),
      peer: Schema.NullOr(Person),
      status: Schema.NullOr(ChatStatus),
      messages: Schema.Array(Message),
      hasOlder: Schema.Boolean,
      outcome: Schema.NullOr(DateOutcome),
      /** Written, but not with the server yet. Photos and recordings are not in here. */
      unsent: Schema.Array(Schema.Struct({ id: MessageId, text: Schema.String })),
    }),
  ),
})
export type ChatCopy = typeof ChatCopy.Type

const CopyJson = Schema.fromJsonString(ChatCopy)
export const encodeCopy = Schema.encodeSync(CopyJson)
const decode = Schema.decodeUnknownOption(CopyJson)

/** Null when it was written by a version of the app that kept something else. */
export const decodeCopy = (text: string) => Option.getOrNull(decode(text))

export interface Chats {
  readonly chats: ReadonlyArray<ChatSummary>
  readonly inbox: Inbox
  readonly remembered: Remembered
}

export const noChats: Chats = { chats: [], inbox: emptyInbox, remembered: new Map() }

/** When the last chat ran out of time, or 0. */
export const lastEnd = ({ chats, inbox, remembered }: Chats, now: number) =>
  [...chats, ...inbox.news.values(), ...[...remembered.values()].map(({ status }) => status)]
    .map((each) => each?.endsAt ?? 0)
    .filter((endsAt) => endsAt <= now)
    .reduce((last, endsAt) => Math.max(last, endsAt), 0)

/** Nothing of a chat that is over gets into the copy. */
export const copyOf = (person: UserId, all: Chats, now: number): ChatCopy => {
  const { inbox, remembered } = all
  const isOpen = (id: ChatId, endsAt: number | null) =>
    isListed(inbox, id) && (endsAt === null || endsAt > now)
  const chats = all.chats
    // The inbox hears first when a chat gets more time.
    .map((chat) => ({ ...chat, endsAt: (inbox.news.get(chat.id) ?? chat).endsAt }))
    .filter(({ id, endsAt }) => isOpen(id, endsAt))
  const isOver = (id: ChatId) =>
    all.chats.some((chat) => chat.id === id) && !chats.some((chat) => chat.id === id)
  return {
    person,
    chats,
    news: [...inbox.news.values()].filter(({ id, endsAt }) => isOpen(id, endsAt)),
    threads: [...remembered.keys()].flatMap((id) => {
      const thread = startOf(remembered, id, inbox, now)
      if (thread === emptyThread || isOver(id)) return []
      const { me, peer, status, messages, older, outcome, pending } = thread
      return {
        id,
        me,
        peer,
        status,
        messages,
        hasOlder: older !== "none",
        outcome,
        unsent: pending.map(({ id, text }) => ({ id, text })),
      }
    }),
  }
}

/** What the app starts with. A chat can have run out of time while the app was closed. */
export const chatsIn = (copy: ChatCopy, now: number): Chats => {
  const all: Chats = {
    chats: copy.chats,
    inbox: { ...emptyInbox, news: new Map(copy.news.map((news) => [news.id, news])) },
    remembered: new Map(
      copy.threads.map(({ id, hasOlder, unsent, ...thread }) => [
        id,
        {
          ...emptyThread,
          ...thread,
          fromBefore: true,
          older: hasOlder ? "more" : "none",
          pending: unsent.map((text) => ({ ...text, file: null, trouble: null })),
        },
      ]),
    ),
  }
  const { chats, news, threads } = copyOf(copy.person, all, now)
  return {
    chats,
    inbox: { ...emptyInbox, news: new Map(news.map((each) => [each.id, each])) },
    remembered: new Map([...all.remembered].filter(([id]) => threads.some((t) => t.id === id))),
  }
}
