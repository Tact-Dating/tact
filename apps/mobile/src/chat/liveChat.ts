import {
  CHAT_SUBPROTOCOL,
  type ChatCommand,
  ChatCommandJson,
  type ChatEvent,
  ChatEventJson,
  type ChatId,
  chatSocketPath,
  type GoodbyeLine,
  MessageId,
} from "@tact/api"
import { Clock, Duration, Effect, Queue, Schema, SubscriptionRef } from "effect"
import * as Socket from "effect/socket/Socket"
import { ConnectionLost, keepConnected } from "../keepConnected.ts"
import {
  disconnected,
  emptyThread,
  lastSeq,
  leave,
  limitOver,
  receive,
  silence,
  type Thread,
  write,
} from "./thread.ts"

export interface LiveChat {
  readonly thread: SubscriptionRef.SubscriptionRef<Thread>
  readonly send: (text: string) => Effect.Effect<void>
  readonly setKeep: (keep: boolean) => Effect.Effect<void>
  /** Ends the chat for both people. Goes out again until the server has done it. */
  readonly leave: (line: GoodbyeLine) => Effect.Effect<void>
  /** Drops the connection and makes a new one, for when the phone wakes up. */
  readonly reconnect: Effect.Effect<void>
}

/** A phone can lose its network without noticing. An unanswered message shows it. */
const ANSWER_WITHIN = Duration.seconds(10)

const encodeCommand = Schema.encodeEffect(ChatCommandJson)
const decodeEvent = Schema.decodeUnknownEffect(ChatEventJson)

/** Keeps one chat connected until it ends or the scope closes. */
export const connectChat = Effect.fnUntraced(function* (options: {
  readonly serverUrl: string
  readonly chatId: ChatId
  readonly token: string
  readonly newId: () => string
  /** Whether someone can see the chat, so that what arrives counts as read. */
  readonly isVisible: () => boolean
}) {
  const thread = yield* SubscriptionRef.make(emptyThread)
  const outgoing = yield* Queue.unbounded<ChatCommand>()
  const socket = yield* Socket.makeWebSocket(options.serverUrl + chatSocketPath(options.chatId), {
    protocols: [CHAT_SUBPROTOCOL, options.token],
  })

  /** Runs one connection. Succeeds when the chat ended, fails when it was lost. */
  const connection = Effect.fnUntraced(function* (connected: Effect.Effect<void>) {
    yield* Queue.clear(outgoing)
    const reader = yield* socket.reader
    const writer = yield* socket.writer

    const sendPending = Effect.gen(function* () {
      const now = yield* SubscriptionRef.get(thread)
      const { leaving, pending } = now
      if (silence(now) === null) {
        yield* Queue.offerAll(
          outgoing,
          pending.map((message) => ({ _tag: "Send" as const, ...message })),
        )
      }
      if (leaving !== null) yield* Queue.offer(outgoing, { _tag: "Goodbye", line: leaving })
    })

    const confirmSeen = Effect.fnUntraced(function* (event: ChatEvent) {
      if (event._tag === "SaidGoodbye") yield* Queue.offer(outgoing, { _tag: "GoodbyeSeen" })
      const now = yield* SubscriptionRef.get(thread)
      const isNews =
        event._tag === "Opened" || (event._tag === "MessageAdded" && event.message.from !== now.me)
      if (isNews) yield* Queue.offer(outgoing, { _tag: "Read", seq: lastSeq(now) })
    })

    const readUntilEnded = Effect.gen(function* () {
      while (true) {
        for (const data of yield* reader.pull) {
          const event = yield* decodeEvent(data)
          const now = yield* Clock.currentTimeMillis
          const before = yield* SubscriptionRef.getAndUpdate(thread, (thread) =>
            receive(thread, event, now),
          )
          if (event._tag === "Ended") return
          if (event._tag === "Opened") {
            yield* connected
            yield* sendPending
          }
          if (event._tag === "SaidGoodbye") yield* connected
          if (options.isVisible()) yield* confirmSeen(event)
          if (event._tag === "StatusChanged" && silence(before) !== null) yield* sendPending
          // Several messages can be refused at once. One wait covers them all.
          if (event._tag === "SendRefused" && before.limitedUntil === null) {
            yield* Effect.sleep(event.retryAfter).pipe(
              Effect.andThen(SubscriptionRef.update(thread, limitOver)),
              Effect.andThen(sendPending),
              Effect.forkScoped,
            )
          }
        }
      }
    })

    const writeAll = Effect.gen(function* () {
      const command = yield* Queue.take(outgoing)
      yield* writer.write(yield* encodeCommand(command))
    }).pipe(Effect.forever)

    const unanswered = SubscriptionRef.get(thread).pipe(
      Effect.map((now) => {
        const { leaving, limitedUntil, pending } = now
        if (leaving !== null) return leaving
        return limitedUntil === null && silence(now) === null ? pending[0]?.id : undefined
      }),
    )
    const noticeSilence = Effect.gen(function* () {
      const before = yield* unanswered
      yield* Effect.sleep(ANSWER_WITHIN)
      const after = yield* unanswered
      if (before !== undefined && before === after) return yield* new ConnectionLost()
    }).pipe(Effect.forever)

    yield* Effect.raceFirst(
      readUntilEnded,
      Effect.all([writeAll, noticeSilence], { concurrency: "unbounded" }),
    )
  })
  const { reconnect } = yield* keepConnected((connected) =>
    connection(connected).pipe(Effect.onError(() => SubscriptionRef.update(thread, disconnected))),
  )

  const whenOpen = (command: ChatCommand) =>
    Effect.gen(function* () {
      const { phase } = yield* SubscriptionRef.get(thread)
      if (phase === "open") yield* Queue.offer(outgoing, command)
    })

  const live: LiveChat = {
    thread,
    send: Effect.fnUntraced(function* (text) {
      const message = { id: MessageId.make(options.newId()), text }
      const now = yield* SubscriptionRef.updateAndGet(thread, (now) => write(now, message))
      // It goes out when this person can write again.
      if (silence(now) === null) yield* whenOpen({ _tag: "Send", ...message })
    }),
    setKeep: (keep) => whenOpen({ _tag: "Keep", keep }),
    leave: Effect.fnUntraced(function* (line) {
      yield* SubscriptionRef.update(thread, (now) => leave(now, line))
      yield* whenOpen({ _tag: "Goodbye", line })
    }),
    reconnect,
  }
  return live
})
