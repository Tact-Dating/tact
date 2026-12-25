import { useAtomSet } from "@effect/atom-react"
import { type ChatId, MAX_CLIP_WORDS, type MessageId } from "@tact/api"
import { Effect, type SubscriptionRef } from "effect"
import { AsyncResult, Atom } from "effect/reactivity"
import * as Socket from "effect/socket/Socket"
import * as Crypto from "expo-crypto"
import { useEffect } from "react"
import { AppState } from "react-native"
import { inboxAtom } from "../inbox/atoms.ts"
import { SOCKET_URL } from "../server.ts"
import { tokenAtom } from "../session.ts"
import { textOf } from "../speech/phrases.ts"
import { writeDown } from "../speech/writeDown.ts"
import { languageNow } from "../texts/useTexts.ts"
import { forgetFile } from "../video/sendVideo.ts"
import { connectChat, type LiveChat } from "./liveChat.ts"
import { type Remembered, remember, startOf } from "./remembered.ts"
import { savedAtom } from "./saved.ts"
import { sendChatFile } from "./sendChatFile.ts"
import type { emptyThread, Thread } from "./thread.ts"

/** How much of a file in a chat is sent, from 0 to 1. */
export const sentAtom = Atom.family((_: MessageId) => Atom.make(0))

/** Begins with what the phone kept. `KeepChats` forgets them all when the person signs out. */
export const rememberedAtom = Atom.writable(
  (get): Remembered => get.once(savedAtom).remembered,
  (ctx, all: Remembered) => ctx.setSelf(all),
)

/** Remembers a chat for as long as it is open. */
export const useRemember = (id: ChatId, thread: Thread) => {
  const set = useAtomSet(rememberedAtom)
  useEffect(() => set((all) => remember(all, id, thread)), [set, id, thread])
}

/** The chats on the screen. Another one can be connected only to send what was written. */
const shown = new Set<ChatId>()

/** Lets what arrives in this chat count as read while its screen is there. */
export const useShown = (id: ChatId, live: LiveChat | null) => {
  useEffect(() => {
    shown.add(id)
    return () => void shown.delete(id)
  }, [id])
  useEffect(() => {
    if (live !== null) Effect.runFork(live.seen)
  }, [live])
}

const startAtom = Atom.family((id: ChatId) =>
  // Read once: what changes later comes over the connection.
  Atom.make((get) => startOf(get.once(rememberedAtom), id, get.once(inboxAtom), Date.now())),
)

/** The connection to one chat. It lives for as long as a screen uses it. */
export const liveChatAtom = Atom.family((chatId: ChatId) =>
  Atom.make((get) => {
    const token = get(tokenAtom)
    return connectChat({
      serverUrl: SOCKET_URL,
      chatId,
      token,
      start: get.once(startAtom(chatId)),
      newId: Crypto.randomUUID,
      isVisible: () => shown.has(chatId) && AppState.currentState === "active",
      uploadFile: (id, file, asksPerson) =>
        sendChatFile(chatId, id, { ...file, asksPerson }, token, (sent) =>
          get.set(sentAtom(id), sent),
        ),
      wordsIn: async ({ uri }) => {
        const said = textOf((await writeDown(uri, languageNow())) ?? []).slice(0, MAX_CLIP_WORDS)
        return said === "" ? null : said
      },
      forgetFile: ({ uri }) => forgetFile(uri),
    }).pipe(Effect.provide(Socket.layerWebSocketConstructorGlobal))
  }),
)

export const threadAtom = Atom.family((chatId: ChatId) =>
  Atom.make((get) => {
    const live = get(liveChatAtom(chatId))
    if (!AsyncResult.isSuccess(live)) return get.once(startAtom(chatId))
    return get(threadOf(live.value.thread))
  }),
)

const threadOf = Atom.family((thread: SubscriptionRef.SubscriptionRef<typeof emptyThread>) =>
  Atom.subscriptionRef(thread),
)
