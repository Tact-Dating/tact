import { type ChatId, MESSAGES_AT_ONCE } from "@tact/api"
import { type Inbox, isListed, type ListedChat } from "../inbox/news.ts"
import { emptyThread, type Thread } from "./thread.ts"

/**
 * The chats as they were when they were last on the screen, so that they open with their
 * messages. Only in the memory of the app, never stored on the phone.
 */
export type Remembered = ReadonlyMap<ChatId, Thread>

/** Nothing stays of a chat that is over. */
export const remember = (all: Remembered, id: ChatId, thread: Thread): Remembered => {
  // It says nothing new. Without a connection it is the one from before.
  if (thread.phase === "connecting") return all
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
    older: newest.length < messages.length || older !== "none" ? "more" : "none",
    outcome,
  })
}

/** Forgets every chat that isn't open any more. */
export const keepOpen = (
  all: Remembered,
  open: ReadonlyArray<ListedChat>,
  inbox: Inbox,
): Remembered => {
  const left = [...all].filter(
    ([id]) => open.some(({ chat }) => chat.id === id) && isListed(inbox, id),
  )
  return left.length === all.size ? all : new Map(left)
}

/** What a chat can start with. Its time can have run out since. */
export const startOf = (all: Remembered, id: ChatId, inbox: Inbox, now: number): Thread => {
  const thread = all.get(id)
  if (thread === undefined || !isListed(inbox, id)) return emptyThread
  const news = inbox.news.get(id)
  const endsAt = news === undefined ? thread.status?.endsAt : news.endsAt
  return endsAt != null && endsAt <= now ? emptyThread : thread
}
