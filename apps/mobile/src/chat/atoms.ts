import { useAtomSet, useAtomValue } from "@effect/atom-react"
import { type ChatId, MAX_CLIP_WORDS, type MessageId } from "@tact/api"
import { Effect, type SubscriptionRef } from "effect"
import { AsyncResult, Atom } from "effect/reactivity"
import * as Socket from "effect/socket/Socket"
import * as Crypto from "expo-crypto"
import { useEffect } from "react"
import { AppState } from "react-native"
import { inboxAtom } from "../inbox/atoms.ts"
import type { ListedChat } from "../inbox/news.ts"
import { SOCKET_URL } from "../server.ts"
import { tokenAtom } from "../session.ts"
import { textOf } from "../speech/phrases.ts"
import { writeDown } from "../speech/writeDown.ts"
import { languageNow } from "../texts/useTexts.ts"
import { forgetFile } from "../video/sendVideo.ts"
import { connectChat } from "./liveChat.ts"
import { keepOpen, type Remembered, remember, startOf } from "./remembered.ts"
import { sendChatFile } from "./sendChatFile.ts"
import type { emptyThread, Thread } from "./thread.ts"

/** How much of a file in a chat is sent, from 0 to 1. */
export const sentAtom = Atom.family((_: MessageId) => Atom.make(0))

/** `KeepLoaded` forgets them all when the person signs out. */
export const rememberedAtom = Atom.make<Remembered>(new Map())

/** Remembers a chat for as long as it is open. */
export const useRemember = (id: ChatId, thread: Thread) => {
  const set = useAtomSet(rememberedAtom)
  useEffect(() => set((all) => remember(all, id, thread)), [set, id, thread])
}

/** Forgets the chats that ended while nobody looked. `open` is null until the list is there. */
export const useForgetEnded = (open: ReadonlyArray<ListedChat> | null) => {
  const set = useAtomSet(rememberedAtom)
  const inbox = useAtomValue(inboxAtom)
  useEffect(() => {
    if (open !== null) set((all) => keepOpen(all, open, inbox))
  }, [set, open, inbox])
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
      isVisible: () => AppState.currentState === "active",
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
