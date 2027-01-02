import {
  ARRIVED_AT_ONCE,
  type ChatId,
  type ChatNews,
  type ChatSummary,
  type InboxEvent,
} from "@tact/api"
import { isOnHold, openUntil } from "../chat/timeLeft.ts"
import { shortWhen } from "../dates/days.ts"
import type { Texts } from "../texts/languages.ts"

/** What the app knows about all chats without opening them. */
export interface Inbox {
  readonly news: ReadonlyMap<ChatId, ChatNews>
  /** Chats that ended while the app was open. The list may still hold them. */
  readonly gone: ReadonlySet<ChatId>
  /** Those of them that this person has left. The server may not know that yet. */
  readonly left: ReadonlySet<ChatId>
}

export const emptyInbox: Inbox = { news: new Map(), gone: new Set(), left: new Set() }

/** Takes out the chats that this person has left. */
export const without = (inbox: Inbox, left: ReadonlySet<ChatId>): Inbox =>
  left.size === 0
    ? inbox
    : {
        news: new Map([...inbox.news].filter(([id]) => !left.has(id))),
        gone: new Set([...inbox.gone, ...left]),
        left,
      }

export const receive = (
  { news, gone, left }: Inbox,
  event: Exclude<InboxEvent, { _tag: "ProfileChanged" }>,
): Inbox => {
  switch (event._tag) {
    case "Inbox":
      return { left, gone, news: new Map(event.chats.map((chat) => [chat.id, chat])) }
    case "ChatChanged":
      return { left, gone, news: new Map(news).set(event.chat.id, event.chat) }
    case "ChatGone": {
      const rest = new Map(news)
      rest.delete(event.id)
      return { left, news: rest, gone: new Set(gone).add(event.id) }
    }
  }
}

/**
 * What this phone just learned of, up to the newest message of each chat. `told` is what the
 * server knows already. In a chat on the screen the messages are read at once.
 */
export const arrivedIn = (
  { news }: Inbox,
  told: ReadonlyMap<ChatId, number>,
  isOnScreen: (id: ChatId) => boolean,
) =>
  [...news.values()]
    .filter(
      ({ id, unread, newest, saidGoodbye }) =>
        unread > 0 && !saidGoodbye && newest > (told.get(id) ?? 0) && !isOnScreen(id),
    )
    .slice(0, ARRIVED_AT_ONCE)
    .map(({ id, newest }) => ({ id, seq: newest }))

/** The other person can still be there. After a goodbye only their line is left. */
export const isListed = ({ news, gone }: Inbox, id: ChatId) =>
  !gone.has(id) && news.get(id)?.saidGoodbye !== true

const isOpen = (endsAt: number | null, now: number) => endsAt === null || endsAt > now

/** The number next to a chat. A new chat, a goodbye or a question about a date count as one. */
export const countOf = (news: ChatNews | undefined) => {
  if (news === undefined) return 0
  const waits = news.isNew || news.saidGoodbye || news.date?.asks != null
  return Math.max(news.unread, waits ? 1 : 0)
}

/** There is something to do in this chat, not only to read. */
export const needsYou = (news: ChatNews | undefined) =>
  news !== undefined && (news.yourTurn || news.saidGoodbye || news.date?.asks != null)

export const hasNews = ({ news }: Inbox, now: number) =>
  [...news.values()].some((chat) => isOpen(chat.endsAt, now) && countOf(chat) > 0)

/** The chat with the next date that both agreed on, for whoever comes from its reminder. */
export const nextDate = ({ news }: Inbox, now: number): ChatId | null => {
  let next: { readonly id: ChatId; readonly startsAt: number } | null = null
  for (const { id, date } of news.values()) {
    if (!date || date.asks === "answer" || date.startsAt <= now) continue
    if (next === null || date.startsAt < next.startsAt) next = { id, startsAt: date.startsAt }
  }
  return next?.id ?? null
}

/** One line of the list. */
export interface ListedChat {
  readonly chat: ChatSummary
  readonly news: ChatNews | undefined
  readonly endsAt: number | null
}

/** The chats that are still open, those with the latest change first. */
export const listChats = (
  chats: ReadonlyArray<ChatSummary>,
  { news, gone }: Inbox,
  now: number,
): ReadonlyArray<ListedChat> =>
  chats
    .map((chat) => {
      const its = news.get(chat.id)
      return { chat, news: its, endsAt: its === undefined ? chat.endsAt : its.endsAt }
    })
    .filter(({ chat, endsAt }) => isOpen(endsAt, now) && !gone.has(chat.id))
    .sort((a, b) => (b.news?.changedAt ?? 0) - (a.news?.changedAt ?? 0))

/** Chats that began after the list was loaded, so it has to be loaded again. */
export const notListed = (chats: ReadonlyArray<ChatSummary>, { news }: Inbox) =>
  [...news.keys()].filter((id) => !chats.some((chat) => chat.id === id))

const QUESTIONS = { answer: "asksYouOut", stillOn: "stillOn", howItWent: "howWasIt" } as const

/** Two hearts opened it, and nobody has written. Whoever sent a note waits for an answer instead. */
const isNewMatch = (news: ChatNews | undefined) =>
  news?.isNew === true && news.unread === 0 && !news.yourTurn && news.silence !== "waiting"

/** The line under the name. */
export const lineOf = ({ news, endsAt }: ListedChat, now: number, texts: Texts) => {
  if (news?.saidGoodbye) return texts.chats.saidGoodbye
  if (news?.date) {
    const { startsAt, asks } = news.date
    if (asks !== null) return texts.dates[QUESTIONS[asks]]
    return texts.dates.listed(shortWhen(startsAt, texts))
  }
  // A chat with a date can be open for weeks too, but then the news would say so.
  if (news !== undefined && isOnHold(endsAt, now)) return texts.chats.paused
  // They may have left the screen that told them, without reading it.
  if (isNewMatch(news)) return texts.chats.match
  if (!news?.yourTurn) return endsAt === null ? texts.chats.kept : openUntil(endsAt, now, texts)
  const { newMessages, yourTurn } = texts.chats
  return news.unread > 0 ? `${newMessages(news.unread)}. ${yourTurn}.` : yourTurn
}

/** How long the chat stays, under that line. Null when the line has said it, or nobody can know. */
export const endOf = (listed: ListedChat, now: number, texts: Texts) => {
  const { news, endsAt } = listed
  if (news?.saidGoodbye) return texts.chats.tapToRead
  const date = news?.date
  // They agreed on a date that is still ahead.
  if (endsAt !== null && date && date.asks !== "answer" && date.startsAt > now)
    return texts.dates.openUntil
  if (isOnHold(endsAt, now)) return null
  const end = openUntil(endsAt, now, texts)
  return end === lineOf(listed, now, texts) ? null : end
}
