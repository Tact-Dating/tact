import {
  CHAT_SUBPROTOCOL,
  ChatClose,
  type ChatId,
  INBOX_PATH,
  INBOX_PING,
  INBOX_PONG,
  InboxEventJson,
} from "@tact/api"
import { Duration, Effect, Ref, SubscriptionRef } from "effect"
import * as Socket from "effect/socket/Socket"
import { ConnectionLost, keepConnected } from "../keepConnected.ts"
import { readEvent } from "../readEvent.ts"
import { arrivedIn, type Inbox, receive } from "./news.ts"

/** How often the app asks whether the server is still there, and how long that may take. */
const ASK_EVERY = Duration.seconds(30)

const decodeEvent = readEvent(InboxEventJson, "Inbox")

export interface LiveInbox {
  readonly inbox: SubscriptionRef.SubscriptionRef<Inbox>
  readonly reconnect: Effect.Effect<void>
}

/** Stays connected to the own inbox until the scope closes. */
export const connectInbox = Effect.fnUntraced(function* (options: {
  readonly serverUrl: string
  readonly token: string
  /** What the phone kept of it. */
  readonly start: Inbox
  /** The account's other phones were signed out. This one may be among them. */
  readonly onSignedOutElsewhere: Effect.Effect<void>
  /** The server is there. Whatever it said before that didn't arrive. */
  readonly onConnected?: Effect.Effect<void>
  readonly onProfileChanged?: Effect.Effect<void>
  /** Tells the server that messages have arrived on this phone, for whoever wrote them. */
  readonly sayArrived?: (chats: ReturnType<typeof arrivedIn>) => Effect.Effect<unknown, unknown>
  readonly isOnScreen?: (id: ChatId) => boolean
  /** The connection broke, or there was none. */
  readonly onLost?: Effect.Effect<void>
}) {
  const inbox = yield* SubscriptionRef.make(options.start)
  const socket = yield* Socket.makeWebSocket(options.serverUrl + INBOX_PATH, {
    protocols: [CHAT_SUBPROTOCOL, options.token],
  })

  const { sayArrived, isOnScreen = () => false } = options
  /** Up to which message the server knows that, in each chat. */
  const told = new Map<ChatId, number>()
  const scope = yield* Effect.scope
  const tellArrived = Effect.gen(function* () {
    const chats = arrivedIn(yield* SubscriptionRef.get(inbox), told, isOnScreen)
    if (sayArrived === undefined || chats.length === 0) return
    const before = chats.map(({ id }) => told.get(id) ?? 0)
    for (const { id, seq } of chats) told.set(id, seq)
    // The next news brings it up again. Nobody has to hear that it didn't work.
    const forget = Effect.sync(() => {
      chats.forEach(({ id, seq }, at) => {
        if (told.get(id) === seq) told.set(id, before[at] ?? 0)
      })
    })
    yield* sayArrived(chats).pipe(
      Effect.catchCause(() => forget),
      Effect.forkIn(scope),
    )
  })

  const { reconnect } = yield* keepConnected(
    Effect.fnUntraced(function* (connected) {
      const reader = yield* socket.reader
      const writer = yield* socket.writer
      const heard = yield* Ref.make(true)

      const readAll = Effect.gen(function* () {
        while (true) {
          for (const data of yield* reader.pull) {
            yield* Ref.set(heard, true)
            if (data === INBOX_PONG) continue
            const event = yield* decodeEvent(data)
            if (event === null) continue
            if (event._tag === "ProfileChanged") {
              yield* options.onProfileChanged ?? Effect.void
              continue
            }
            yield* SubscriptionRef.update(inbox, (now) => receive(now, event))
            yield* connected
            yield* tellArrived
            if (event._tag === "Inbox") yield* options.onConnected ?? Effect.void
          }
        }
      })
      // A phone can lose its network without noticing.
      const askAgain = Effect.gen(function* () {
        if (!(yield* Ref.getAndSet(heard, false))) return yield* new ConnectionLost()
        yield* writer.write(INBOX_PING)
        yield* Effect.sleep(ASK_EVERY)
      }).pipe(Effect.forever)

      yield* Effect.raceFirst(readAll, askAgain).pipe(
        Effect.tapError((error) =>
          error._tag === "SocketError" &&
          error.reason._tag === "SocketCloseError" &&
          error.reason.code === ChatClose.signedOutElsewhere
            ? options.onSignedOutElsewhere
            : Effect.void,
        ),
      )
    }),
    options.onLost,
  )
  return { inbox, reconnect } satisfies LiveInbox
})
