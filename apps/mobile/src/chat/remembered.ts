import { type ChatId, MESSAGES_AT_ONCE } from "@tact/api"
import { type Inbox, isListed, type ListedChat } from "../inbox/news.ts"
import { emptyThread, pendingTexts, type Thread } from "./thread.ts"

/**
 * The chats as they were when they were last on the screen, so that they open with their
 * messages, and the texts that the server doesn't have yet. `KeepChats` keeps them on the phone.
 */
export type Remembered = ReadonlyMap<ChatId, Thread>

/** Nothing stays of a chat that is over. */
export const remember = (all: Remembered, id: ChatId, thread: Thread): Remembered => {
  if (thread.phase === "connecting") {
    // Without a connection it is the one from before. Only what they write here is new.
    const before = all.get(id) ?? emptyThread
    const pending = pendingTexts(thread)
    const isSame =
      pending.length === before.pending.length &&
      pending.every((text, at) => text.id === before.pending[at]?.id)
    return isSame || thread.leaving !== null
      ? all
      : new Map(all).set(id, { ...before, fromBefore: true, pending })
  }
  const next = new Map(all)
  next.delete(id)
  if (thread.phase !== "open" || thread.leaving !== null) return next.size === all.size ? all : next
  const { me, peer, status, messages, older, outcome } = thread
  const newest = messages.slice(-MESSAGES_AT_ONCE)
  return next.set(id, {
    ...emptyThread,
    me,
    peer,
    status,
    messages: newest,
    fromBefore: true,
    pending: pendingTexts(thread),
    older: newest.length < messages.length || older !== "none" ? "more" : "none",
    outcome,
  })
}

/** Forgets every chat that isn't open any more. The inbox can know a new one before the list. */
export const keepOpen = (
  all: Remembered,
  open: ReadonlyArray<Pick<ListedChat, "chat">>,
  inbox: Inbox,
): Remembered => {
  const left = [...all].filter(
    ([id]) =>
      (open.some(({ chat }) => chat.id === id) || inbox.news.has(id)) && isListed(inbox, id),
  )
  return left.length === all.size ? all : new Map(left)
}

/** The chats with texts that still have to reach the server. */
export const unsent = (all: Remembered): ReadonlyArray<ChatId> =>
  [...all].filter(([, { pending }]) => pending.length > 0).map(([id]) => id)

/** What a chat can start with. Its time can have run out since. */
export const startOf = (all: Remembered, id: ChatId, inbox: Inbox, now: number): Thread => {
  const thread = all.get(id)
  if (thread === undefined || !isListed(inbox, id)) return emptyThread
  const news = inbox.news.get(id)
  const endsAt = news === undefined ? thread.status?.endsAt : news.endsAt
  return endsAt != null && endsAt <= now ? emptyThread : thread
}
