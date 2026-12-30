import { type ChatId, MESSAGES_AT_ONCE } from "@tact/api"
import { type Inbox, isListed, type ListedChat } from "../inbox/news.ts"
import { emptyThread, type Thread } from "./thread.ts"

/**
 * The chats as they were when they were last on the screen, so that they open with their
 * messages, and what the server doesn't have yet. `KeepChats` keeps them on the phone.
 *
 * One with the phase "ended" was over before a message got there. It holds nothing but the name.
 */
export type Remembered = ReadonlyMap<ChatId, Thread>

/** So long people can still learn that a message didn't arrive in time. */
const MISSED_STAYS = 24 * 3_600_000

const isMissed = ({ phase }: Thread) => phase === "ended"

/** Nothing stays of what was said. Null when it isn't known who the other person was. */
const missed = ({ me, peer, status, pending }: Thread, now: number): Thread | null =>
  pending.length === 0 || peer === null || status === null
    ? null
    : {
        ...emptyThread,
        phase: "ended",
        me,
        peer,
        status: { ...status, date: null, endsAt: Math.min(status.endsAt ?? now, now) },
      }

const isSame = (one: Thread, other: Thread) =>
  one.said.length === other.said.length &&
  one.said.every(({ command }, at) => command === other.said[at]?.command) &&
  one.pending.length === other.pending.length &&
  one.pending.every(({ id, trouble }, at) => {
    const same = other.pending[at]
    return id === same?.id && trouble === same.trouble
  })

/** Nothing stays of a chat that is over. */
export const remember = (all: Remembered, id: ChatId, thread: Thread, now: number): Remembered => {
  const before = all.get(id) ?? emptyThread
  if (isMissed(before)) return all
  if (thread.phase === "connecting") {
    // Without a connection it is the one from before. Only what they write here is new.
    const { pending, said } = thread
    return isSame(thread, before) || thread.leaving !== null
      ? all
      : new Map(all).set(id, { ...before, fromBefore: true, pending, said })
  }
  const next = new Map(all)
  next.delete(id)
  if (thread.phase === "ended" && thread.leaving === null) {
    const lost = missed(before, now)
    if (lost !== null) return next.set(id, lost)
  }
  if (thread.phase !== "open" || thread.leaving !== null) return next.size === all.size ? all : next
  const { me, peer, status, messages, older, outcome, receipts, pending, said } = thread
  const newest = messages.slice(-MESSAGES_AT_ONCE)
  return next.set(id, {
    ...emptyThread,
    me,
    peer,
    status,
    messages: newest,
    fromBefore: true,
    pending,
    said,
    older: newest.length < messages.length || older !== "none" ? "more" : "none",
    outcome,
    receipts,
  })
}

/** Forgets every chat that isn't open any more. The inbox can know a new one before the list. */
export const keepOpen = (
  all: Remembered,
  open: ReadonlyArray<Pick<ListedChat, "chat">>,
  inbox: Inbox,
  now: number,
): Remembered => {
  const left = [...all].flatMap(([id, thread]): ReadonlyArray<[ChatId, Thread]> => {
    // This person left it, or the other one did, and then that is what the list says.
    if (inbox.left.has(id) || inbox.news.get(id)?.saidGoodbye) return []
    if (isMissed(thread)) {
      return now < (thread.status?.endsAt ?? 0) + MISSED_STAYS ? [[id, thread]] : []
    }
    const isThere = open.some(({ chat }) => chat.id === id) || inbox.news.has(id)
    if (isThere && isListed(inbox, id)) return [[id, thread]]
    const lost = missed(thread, now)
    return lost === null ? [] : [[id, lost]]
  })
  const isUnchanged =
    left.length === all.size && left.every(([id, thread]) => all.get(id) === thread)
  return isUnchanged ? all : new Map(left)
}

/** The chats with something that still has to reach the server. */
export const unsent = (all: Remembered): ReadonlyArray<ChatId> =>
  [...all]
    .filter(([, thread]) => !isMissed(thread) && thread.pending.length + thread.said.length > 0)
    .map(([id]) => id)

/** When a chat ends, as far as this phone knows. */
const endOf = (thread: Thread, id: ChatId, inbox: Inbox) => {
  const news = inbox.news.get(id)
  return (news === undefined ? thread.status?.endsAt : news.endsAt) ?? null
}

const isPast = (endsAt: number | null, now: number) => endsAt !== null && endsAt <= now

/**
 * What a chat can start with. Once its time has run out, only what this person wrote is left,
 * until the server says that it is really over.
 */
export const startOf = (all: Remembered, id: ChatId, inbox: Inbox, now: number): Thread => {
  const thread = all.get(id)
  if (thread === undefined) return emptyThread
  if (isMissed(thread)) return thread
  if (!isListed(inbox, id)) return emptyThread
  if (!isPast(endOf(thread, id, inbox), now)) return thread
  const { me, peer, status, pending, said } = thread
  return pending.length === 0
    ? emptyThread
    : { ...emptyThread, fromBefore: true, me, peer, status, pending, said }
}

/** A chat that was over before a message got there. */
export interface MissedChat {
  readonly id: ChatId
  readonly name: string
}

export const missedChats = (
  all: Remembered,
  inbox: Inbox,
  now: number,
): ReadonlyArray<MissedChat> =>
  [...all].flatMap(([id, thread]) => {
    const { peer, pending } = thread
    if (peer === null || inbox.left.has(id)) return []
    const isTooLate =
      isMissed(thread) ||
      (pending.length > 0 && isListed(inbox, id) && isPast(endOf(thread, id, inbox), now))
    return isTooLate ? [{ id, name: peer.name }] : []
  })

export const withoutMissed = (all: Remembered, id: ChatId): Remembered => {
  const thread = all.get(id)
  if (thread === undefined || !isMissed(thread)) return all
  const next = new Map(all)
  next.delete(id)
  return next
}

/** The files on this phone that still have to be sent. */
export const filesIn = (all: Remembered): ReadonlySet<string> =>
  new Set(
    [...all.values()].flatMap(({ pending }) =>
      pending.flatMap(({ file }) => (file === null ? [] : [file.uri])),
    ),
  )
