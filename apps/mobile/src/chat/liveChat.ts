import {
  CHAT_SUBPROTOCOL,
  type ChatCommand,
  ChatCommandJson,
  ChatEventJson,
  type ChatId,
  chatSocketPath,
  MessageId,
} from "@tact/api"
import { Clock, Data, Duration, Effect, Queue, Ref, Schema, SubscriptionRef } from "effect"
import * as Socket from "effect/socket/Socket"
import { disconnected, emptyThread, limitOver, receive, type Thread, write } from "./thread.ts"

export interface LiveChat {
  readonly thread: SubscriptionRef.SubscriptionRef<Thread>
  readonly send: (text: string) => Effect.Effect<void>
  readonly setKeep: (keep: boolean) => Effect.Effect<void>
  /** Drops the connection and makes a new one, for when the phone wakes up. */
  readonly reconnect: Effect.Effect<void>
}

class ConnectionLost extends Data.TaggedError("ConnectionLost") {}

/** A phone can lose its network without noticing. An unanswered message shows it. */
const ANSWER_WITHIN = Duration.seconds(10)

/** Half a second at first, doubling to 15 seconds while the server stays away. */
const waitBefore = (attempt: number) => Duration.millis(Math.min(500 * 2 ** attempt, 15_000))

const encodeCommand = Schema.encodeEffect(ChatCommandJson)
const decodeEvent = Schema.decodeUnknownEffect(ChatEventJson)

/** Keeps one chat connected until it ends or the scope closes. */
export const connectChat = Effect.fnUntraced(function* (options: {
  readonly serverUrl: string
  readonly chatId: ChatId
  readonly token: string
  readonly newId: () => string
}) {
  const thread = yield* SubscriptionRef.make(emptyThread)
  const outgoing = yield* Queue.unbounded<ChatCommand>()
  const restarts = yield* Queue.sliding<void>(1)
  const failedAttempts = yield* Ref.make(0)
  const socket = yield* Socket.makeWebSocket(options.serverUrl + chatSocketPath(options.chatId), {
    protocols: [CHAT_SUBPROTOCOL, options.token],
  })

  /** Runs one connection. Succeeds when the chat ended, fails when it was lost. */
  const connection = Effect.gen(function* () {
    yield* Queue.clear(outgoing)
    const reader = yield* socket.reader
    const writer = yield* socket.writer

    const sendPending = Effect.gen(function* () {
      const { pending, status } = yield* SubscriptionRef.get(thread)
      if (status?.paused) return
      yield* Queue.offerAll(
        outgoing,
        pending.map((message) => ({ _tag: "Send" as const, ...message })),
      )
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
            yield* Ref.set(failedAttempts, 0)
            yield* sendPending
          }
          if (event._tag === "StatusChanged" && before.status?.paused) yield* sendPending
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
      Effect.map(({ limitedUntil, pending, status }) =>
        limitedUntil === null && !status?.paused ? pending[0]?.id : undefined,
      ),
    )
    const noticeSilence = Effect.gen(function* () {
      const before = yield* unanswered
      yield* Effect.sleep(ANSWER_WITHIN)
      const after = yield* unanswered
      if (before !== undefined && before === after) return yield* new ConnectionLost()
    }).pipe(Effect.forever)

    const restartOnRequest = Queue.take(restarts).pipe(
      Effect.andThen(Effect.fail(new ConnectionLost())),
    )

    yield* Effect.raceFirst(
      readUntilEnded,
      Effect.all([writeAll, noticeSilence, restartOnRequest], { concurrency: "unbounded" }),
    )
  }).pipe(
    Effect.scoped,
    Effect.onError(() => SubscriptionRef.update(thread, disconnected)),
  )

  const untilEnded: Effect.Effect<void> = connection.pipe(
    Effect.catchCause(() =>
      Effect.gen(function* () {
        const attempt = yield* Ref.getAndUpdate(failedAttempts, (count) => count + 1)
        // Waking the phone skips the rest of the wait.
        yield* Effect.raceFirst(Effect.sleep(waitBefore(attempt)), Queue.take(restarts))
        yield* untilEnded
      }),
    ),
  )
  yield* Effect.forkScoped(untilEnded)

  const whenOpen = (command: ChatCommand) =>
    Effect.gen(function* () {
      const { phase } = yield* SubscriptionRef.get(thread)
      if (phase === "open") yield* Queue.offer(outgoing, command)
    })

  const live: LiveChat = {
    thread,
    send: Effect.fnUntraced(function* (text) {
      const message = { id: MessageId.make(options.newId()), text }
      yield* SubscriptionRef.update(thread, (now) => write(now, message))
      yield* whenOpen({ _tag: "Send", ...message })
    }),
    setKeep: (keep) => whenOpen({ _tag: "Keep", keep }),
    reconnect: Effect.asVoid(Queue.offer(restarts, undefined)),
  }
  return live
})
