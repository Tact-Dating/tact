import { useAtomSet, useAtomValue } from "@effect/atom-react"
import { type ChatId, MAX_CLIP_WORDS, type MessageId } from "@tact/api"
import { Effect, type SubscriptionRef } from "effect"
import { AsyncResult, Atom } from "effect/reactivity"
import * as Socket from "effect/socket/Socket"
import * as Crypto from "expo-crypto"
import { useEffect } from "react"
import { AppState } from "react-native"
import { profileAtom } from "../api.ts"
import { inboxAtom } from "../inbox/atoms.ts"
import { notSavedAtom } from "../offline/outbox.ts"
import { noticeTrouble, reconnectOnBack } from "../offline/watch.ts"
import { SOCKET_URL } from "../server.ts"
import { tokenAtom } from "../session.ts"
import { spokenBy } from "../speech/listen.ts"
import { textOf } from "../speech/phrases.ts"
import { writeDown } from "../speech/writeDown.ts"
import { textsOf } from "../texts/languages.ts"
import { languageNow } from "../texts/useTexts.ts"
import { connectChat, type LiveChat } from "./liveChat.ts"
import { type Remembered, remember, startOf } from "./remembered.ts"
import { withSaid } from "./said.ts"
import { savedAtom } from "./saved.ts"
import { sendChatFile } from "./sendChatFile.ts"
import type { emptyThread } from "./thread.ts"
import { forgetFiles, holdFile } from "./unsentFiles.ts"

/** How much of a file in a chat is sent, from 0 to 1. */
export const sentAtom = Atom.family((_: MessageId) => Atom.make(0))

/** Begins with what the phone kept. `KeepChats` forgets them all when the person signs out. */
export const rememberedAtom = Atom.writable(
  (get): Remembered => get.once(savedAtom).remembered,
  (ctx, all: Remembered) => ctx.setSelf(all),
)

/** Remembers a chat for as long as it is open. */
export const useRemember = (id: ChatId) => {
  const set = useAtomSet(rememberedAtom)
  const thread = useAtomValue(liveThreadAtom(id))
  useEffect(() => set((all) => remember(all, id, thread, Date.now())), [set, id, thread])
}

/** Messages with links that someone wanted to see. Only until the app is closed. */
export const openedLinksAtom = Atom.keepAlive(
  Atom.make<ReadonlySet<MessageId>>(new Set<MessageId>()),
)

/** Messages that seem to ask for money, and are fine. Only until the app is closed. */
export const fineAtom = Atom.keepAlive(Atom.make<ReadonlySet<MessageId>>(new Set<MessageId>()))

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

/** Two connections can want to send the same file, when a chat closes while it is on its way. */
const uploads = new Map<MessageId, ReturnType<typeof sendChatFile>>()

const uploadOnce = (id: MessageId, upload: () => ReturnType<typeof sendChatFile>) => {
  const running = uploads.get(id) ?? upload().finally(() => uploads.delete(id))
  uploads.set(id, running)
  return running
}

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
        uploadOnce(id, () =>
          sendChatFile(chatId, id, { ...file, asksPerson }, token, (sent) =>
            get.set(sentAtom(id), sent),
          ),
        ),
      wordsIn: async ({ uri }) => {
        // No screen may have asked for the profile yet, and guessing would give wrong words.
        const onProfile = await Effect.runPromise(
          get.resultOnce(profileAtom).pipe(
            Effect.map((profile) => profile?.details.languages ?? []),
            Effect.timeout("10 seconds"),
            Effect.catch(() => Effect.succeed([])),
          ),
        )
        const heard = await writeDown(uri, spokenBy(languageNow(), onProfile), token)
        const said = textOf(heard).slice(0, MAX_CLIP_WORDS)
        return said === "" ? null : said
      },
      holdFile: ({ uri }) => holdFile(uri),
      forgetFile: ({ uri }) => forgetFiles([uri]),
      onLost: noticeTrouble,
      onLateRefusal: (reason) => {
        const { dates } = textsOf[languageNow()]
        // The other person was faster. Their question is in the chat now.
        if (reason !== "taken") get.set(notSavedAtom, dates.problems[reason])
      },
    }).pipe(
      Effect.tap(({ reconnect }) => reconnectOnBack(reconnect)),
      Effect.provide(Socket.layerWebSocketConstructorGlobal),
    )
  }),
)

/** What the server knows, and what still waits for it. */
const liveThreadAtom = Atom.family((chatId: ChatId) =>
  Atom.make((get) => {
    const live = get(liveChatAtom(chatId))
    if (!AsyncResult.isSuccess(live)) return get.once(startAtom(chatId))
    return get(threadOf(live.value.thread))
  }),
)

/** A chat as the screen shows it. */
export const threadAtom = Atom.family((chatId: ChatId) =>
  Atom.map(liveThreadAtom(chatId), withSaid),
)

const threadOf = Atom.family((thread: SubscriptionRef.SubscriptionRef<typeof emptyThread>) =>
  Atom.subscriptionRef(thread),
)
