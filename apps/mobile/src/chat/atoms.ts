import type { ChatId } from "@tact/api"
import { Effect, type SubscriptionRef } from "effect"
import { AsyncResult, Atom } from "effect/reactivity"
import * as Socket from "effect/socket/Socket"
import * as Crypto from "expo-crypto"
import { AppState } from "react-native"
import { SOCKET_URL } from "../server.ts"
import { tokenAtom } from "../session.ts"
import { forgetFile } from "../video/sendVideo.ts"
import { connectChat } from "./liveChat.ts"
import { sendChatFile } from "./sendChatFile.ts"
import { emptyThread } from "./thread.ts"

/** The connection to one chat. It lives for as long as a screen uses it. */
export const liveChatAtom = Atom.family((chatId: ChatId) =>
  Atom.make((get) => {
    const token = get(tokenAtom)
    return connectChat({
      serverUrl: SOCKET_URL,
      chatId,
      token,
      newId: Crypto.randomUUID,
      isVisible: () => AppState.currentState === "active",
      uploadFile: (id, file) => sendChatFile(chatId, id, file, token),
      // Phones don't write down speech yet.
      wordsIn: async () => null,
      forgetFile: ({ uri }) => forgetFile(uri),
    }).pipe(Effect.provide(Socket.layerWebSocketConstructorGlobal))
  }),
)

export const threadAtom = Atom.family((chatId: ChatId) =>
  Atom.make((get) => {
    const live = get(liveChatAtom(chatId))
    if (!AsyncResult.isSuccess(live)) return emptyThread
    return get(threadOf(live.value.thread))
  }),
)

const threadOf = Atom.family((thread: SubscriptionRef.SubscriptionRef<typeof emptyThread>) =>
  Atom.subscriptionRef(thread),
)
