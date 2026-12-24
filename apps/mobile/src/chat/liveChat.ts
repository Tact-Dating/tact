import {
  CHAT_SUBPROTOCOL,
  type ChatCommand,
  ChatCommandJson,
  type ChatDate,
  type ChatEvent,
  ChatEventJson,
  type ChatId,
  type ChatPhotoRefusal,
  chatSocketPath,
  type GoodbyeLine,
  MessageId,
} from "@tact/api"
import { Clock, Duration, Effect, Queue, Schema, Stream, SubscriptionRef } from "effect"
import * as Socket from "effect/socket/Socket"
import { ConnectionLost, keepConnected } from "../keepConnected.ts"
import {
  disconnected,
  drop,
  emptyThread,
  type LocalPhoto,
  lastSeq,
  leave,
  limitOver,
  type PendingMessage,
  pendingTexts,
  photoTrouble,
  receive,
  type Thread,
  write,
} from "./thread.ts"

export type DateCommand = Extract<
  ChatCommand,
  { _tag: "AskForDate" | "AnswerDate" | "CancelDate" | "ConfirmDate" | "SayHowItWent" }
>

export interface LiveChat {
  readonly thread: SubscriptionRef.SubscriptionRef<Thread>
  readonly send: (text: string) => Effect.Effect<void>
  /** Shows the photo at once, and says there if it could not be sent. */
  readonly sendPhoto: (photo: LocalPhoto) => Effect.Effect<void>
  readonly retryPhoto: (id: MessageId) => Effect.Effect<void>
  readonly dropPhoto: (id: MessageId) => Effect.Effect<void>
  readonly setKeep: (keep: boolean) => Effect.Effect<void>
  /** Only goes out while connected. What came of it is in the thread. */
  readonly aboutDate: (command: DateCommand) => Effect.Effect<void>
  /** Ends the chat for both people. Goes out again until the server has done it. */
  readonly leave: (line: GoodbyeLine) => Effect.Effect<void>
  /** Drops the connection and makes a new one, for when the phone wakes up. */
  readonly reconnect: Effect.Effect<void>
}

/** A phone can lose its network without noticing. An unanswered message shows it. */
const ANSWER_WITHIN = Duration.seconds(10)

/** How long a photo that was sent stays on the phone if the server doesn't show it to us. */
const PHOTO_SHOWN_WITHIN = Duration.minutes(5)

const sendOf = ({ id, text }: PendingMessage) => ({ _tag: "Send", id, text }) as const

const isOtherDate = (before: ChatDate | null | undefined, now: ChatDate | null) =>
  before?.id !== now?.id || before?.state !== now?.state || before?.bothLiked !== now?.bothLiked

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
  /** Says why the server didn't take the photo, or null when it did. */
  readonly uploadPhoto: (id: MessageId, photo: LocalPhoto) => Promise<ChatPhotoRefusal | null>
  /** Deletes the photo from the phone. */
  readonly forgetPhoto: (photo: LocalPhoto) => void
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
      const { leaving, status } = now
      if (!status?.paused) yield* Queue.offerAll(outgoing, pendingTexts(now).map(sendOf))
      if (leaving !== null) yield* Queue.offer(outgoing, { _tag: "Goodbye", line: leaving })
    })

    const confirmSeen = Effect.fnUntraced(function* (event: ChatEvent, before: Thread) {
      if (event._tag === "SaidGoodbye") yield* Queue.offer(outgoing, { _tag: "GoodbyeSeen" })
      const now = yield* SubscriptionRef.get(thread)
      const isNews =
        event._tag === "Opened" ||
        (event._tag === "MessageAdded" && event.message.from !== now.me) ||
        (event._tag === "StatusChanged" && isOtherDate(before.status?.date, event.status.date))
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
          if (options.isVisible()) yield* confirmSeen(event, before)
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
      Effect.map((now) => {
        if (now.leaving !== null) return now.leaving
        const waits = now.limitedUntil !== null || now.status?.paused
        return waits ? undefined : pendingTexts(now)[0]?.id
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

  const upload = Effect.fnUntraced(function* (id: MessageId, photo: LocalPhoto) {
    const trouble = yield* Effect.tryPromise(() => options.uploadPhoto(id, photo)).pipe(
      Effect.tapError((error) => Effect.logWarning("A photo was not sent", error)),
      Effect.orElseSucceed(() => "unreachable" as const),
    )
    if (trouble !== null) {
      return yield* SubscriptionRef.update(thread, (now) => photoTrouble(now, id, trouble))
    }
    // The chat shows the one on the phone until it has the one from the server.
    yield* SubscriptionRef.changes(thread).pipe(
      Stream.filter(({ pending }) => pending.every((message) => message.id !== id)),
      Stream.take(1),
      Stream.runDrain,
      Effect.timeoutOption(PHOTO_SHOWN_WITHIN),
    )
    options.forgetPhoto(photo)
  })
  const pendingPhoto = (id: MessageId) =>
    SubscriptionRef.get(thread).pipe(
      Effect.map(({ pending }) => pending.find((message) => message.id === id)?.photo ?? null),
    )

  const live: LiveChat = {
    thread,
    send: Effect.fnUntraced(function* (text) {
      const message = { id: MessageId.make(options.newId()), text, photo: null }
      yield* SubscriptionRef.update(thread, (now) => write(now, message))
      yield* whenOpen(sendOf(message))
    }),
    sendPhoto: Effect.fnUntraced(function* (photo) {
      const id = MessageId.make(options.newId())
      const message = { id, text: "", photo: { ...photo, trouble: null } }
      yield* SubscriptionRef.update(thread, (now) => write(now, message))
      yield* upload(id, photo)
    }),
    retryPhoto: Effect.fnUntraced(function* (id) {
      const photo = yield* pendingPhoto(id)
      if (photo === null || photo.trouble === null) return
      yield* SubscriptionRef.update(thread, (now) => photoTrouble(now, id, null))
      yield* upload(id, photo)
    }),
    dropPhoto: Effect.fnUntraced(function* (id) {
      const photo = yield* pendingPhoto(id)
      yield* SubscriptionRef.update(thread, (now) => drop(now, id))
      if (photo !== null) options.forgetPhoto(photo)
    }),
    setKeep: (keep) => whenOpen({ _tag: "Keep", keep }),
    aboutDate: whenOpen,
    leave: Effect.fnUntraced(function* (line) {
      yield* SubscriptionRef.update(thread, (now) => leave(now, line))
      yield* whenOpen({ _tag: "Goodbye", line })
    }),
    reconnect,
  }
  return live
})
