import type { ChatId } from "@tact/api"
import { Data, Effect, Stream, SubscriptionRef } from "effect"
import * as Socket from "effect/socket/Socket"
import * as Crypto from "expo-crypto"
import { noticeTrouble } from "../offline/watch.ts"
import { SOCKET_URL } from "../server.ts"
import { connectChat, type Goodbye } from "./liveChat.ts"
import { emptyThread } from "./thread.ts"

/** The server didn't say that the chat is over. */
export class GoodbyeLost extends Data.TaggedError("GoodbyeLost") {}

const TAKES = "15 seconds"

/** Connects to a chat that is on no screen any more, only to end it for both people. */
export const sayGoodbye = Effect.fnUntraced(
  function* (chatId: ChatId, goodbye: Goodbye, token: string) {
    const live = yield* connectChat({
      serverUrl: SOCKET_URL,
      chatId,
      token,
      start: emptyThread,
      newId: Crypto.randomUUID,
      isVisible: () => false,
      uploadFile: async () => null,
      wordsIn: async () => null,
      holdFile: () => () => undefined,
      forgetFile: () => undefined,
    })
    yield* live.leave(goodbye)
    yield* SubscriptionRef.changes(live.thread).pipe(
      // The other person can have been faster.
      Stream.filter(({ phase }) => phase === "ended" || phase === "goodbye"),
      Stream.take(1),
      Stream.runDrain,
      Effect.timeoutOrElse({
        duration: TAKES,
        orElse: () => noticeTrouble.pipe(Effect.andThen(new GoodbyeLost())),
      }),
    )
  },
  Effect.scoped,
  Effect.provide(Socket.layerWebSocketConstructorGlobal),
)
