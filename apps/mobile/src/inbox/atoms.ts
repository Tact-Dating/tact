import { useAtomValue } from "@effect/atom-react"
import type { ChatId } from "@tact/api"
import { Effect, type SubscriptionRef } from "effect"
import { AsyncResult, Atom } from "effect/reactivity"
import * as Socket from "effect/socket/Socket"
import { useCallback } from "react"
import { chatsAtom, profileAtom, startedChatsAtom, TactApi } from "../api.ts"
import { savedAtom } from "../chat/saved.ts"
import { isOnScreen } from "../chat/shown.ts"
import { hiddenPeople, leftChats } from "../offline/actions.ts"
import { outboxAtom } from "../offline/outbox.ts"
import { noticeTrouble, reconnectOnBack } from "../offline/watch.ts"
import { inCheck } from "../profile/inCheck.ts"
import { safetyNewsAtom } from "../safety/newsAtoms.ts"
import { SOCKET_URL } from "../server.ts"
import { askWhoIAmAtom, sessionAtom, tokenAtom } from "../session.ts"
import { storage } from "../storage.ts"
import { useNow } from "../useNow.ts"
import { useOnReturn } from "../useOnReturn.ts"
import { connectInbox } from "./liveInbox.ts"
import { type emptyInbox, hasNews, without } from "./news.ts"

/** What changed about the photos, and the message that says why. */
const refreshBoth = (get: Atom.AtomContext) => {
  get.refresh(profileAtom)
  get.refresh(safetyNewsAtom)
}

/**
 * The one connection for all chats and for what a moderator decides about the own photos. The
 * tabs keep it, so it lives as long as they do.
 */
const liveInboxAtom = TactApi.runtime.atom((get) =>
  Effect.flatMap(TactApi, (api) =>
    connectInbox({
      serverUrl: SOCKET_URL,
      token: get(tokenAtom),
      start: get.once(savedAtom).inbox,
      onSignedOutElsewhere: Effect.sync(() => get.set(askWhoIAmAtom, get.once(askWhoIAmAtom) + 1)),
      // A decision may have been made while nobody was connected.
      onConnected: Effect.sync(() => {
        const profile = AsyncResult.getOrElse(get.once(profileAtom), () => undefined)
        if (inCheck(profile).length > 0) refreshBoth(get)
      }),
      onProfileChanged: Effect.sync(() => refreshBoth(get)),
      onLost: noticeTrouble,
      sayArrived: (chats) => api("MessagesArrived", { chats }),
      isOnScreen,
    }),
  ).pipe(
    Effect.tap(({ reconnect }) => reconnectOnBack(reconnect)),
    Effect.provide(Socket.layerWebSocketConstructorGlobal),
  ),
)

export const inboxAtom = Atom.make((get) => {
  const live = get(liveInboxAtom)
  const inbox = AsyncResult.isSuccess(live)
    ? get(inboxOf(live.value.inbox))
    : get.once(savedAtom).inbox
  return without(inbox, get(leftChatsAtom))
})

/** After a goodbye, a block or a report a chat is gone from this phone at once. */
const leftChatsAtom = Atom.make((get): ReadonlySet<ChatId> => {
  const entries = get(outboxAtom)
  const people = hiddenPeople(entries)
  const listed = AsyncResult.getOrElse(get(chatsAtom), () => get(savedAtom).chats)
  const theirs = [...listed, ...get(startedChatsAtom)].filter(({ peer }) => people.has(peer.id))
  return new Set([...leftChats(entries), ...theirs.map(({ id }) => id)])
})

const inboxOf = Atom.family((inbox: SubscriptionRef.SubscriptionRef<typeof emptyInbox>) =>
  Atom.subscriptionRef(inbox),
)

const KEY = "tact-welcome-read"

const welcomeReadBy = Atom.make(storage.read(KEY)).pipe(Atom.keepAlive)

/** Whether this person has opened the messages from Tact on this phone. */
export const welcomeReadAtom = Atom.writable(
  (get) => get(welcomeReadBy) === get(sessionAtom)?.me.id,
  (ctx, _: true) => {
    const id = ctx.get(sessionAtom)?.me.id
    if (id === undefined) return
    storage.write(KEY, id)
    ctx.set(welcomeReadBy, id)
  },
)

/** Keeps the inbox connected. */
export const useLive = () => {
  const connected = useAtomValue(liveInboxAtom)
  const live = AsyncResult.isSuccess(connected) ? connected.value : null
  useOnReturn(useCallback(() => live && Effect.runFork(live.reconnect), [live]))
}

/** Keeps the inbox connected, and says whether the chats have anything new. */
export const useInbox = () => {
  useLive()
  const inbox = useAtomValue(inboxAtom)
  const welcomeRead = useAtomValue(welcomeReadAtom)
  return hasNews(inbox, useNow()) || !welcomeRead
}
