import {
  CHAT_SUBPROTOCOL,
  type ChatCommand,
  ChatCommandJson,
  type ChatDate,
  type ChatEvent,
  ChatEventJson,
  type ChatId,
  chatSocketPath,
  type DateRefusal,
  MessageId,
} from "@tact/api"
import { Clock, Duration, Effect, Queue, Schema, Stream, SubscriptionRef } from "effect"
import * as Socket from "effect/socket/Socket"
import { ConnectionLost, keepConnected } from "../keepConnected.ts"
import { readEvent } from "../readEvent.ts"
import {
  askPerson,
  disconnected,
  drop,
  type FileTrouble,
  fileTrouble,
  firstSeq,
  type LocalFile,
  lastSeq,
  leave,
  limitOver,
  lostFiles,
  type PendingMessage,
  pendingTexts,
  receive,
  type SaidCommand,
  saidSent,
  say,
  silence,
  startAgain,
  type Thread,
  wantOlder,
  withoutWords,
  write,
} from "./thread.ts"

export type DateCommand = Exclude<SaidCommand, { _tag: "Keep" }>

/** The line, and how it is meant when it cancels a date. */
export type Goodbye = Omit<Extract<ChatCommand, { _tag: "Goodbye" }>, "_tag">

export interface LiveChat {
  readonly thread: SubscriptionRef.SubscriptionRef<Thread>
  readonly send: (text: string) => Effect.Effect<void>
  /** Shows the file at once, and says there if it could not be sent. */
  readonly sendFile: (file: LocalFile) => Effect.Effect<void>
  readonly retryFile: (id: MessageId) => Effect.Effect<void>
  /** Sends a file that the check refused to a moderator. The other person sees it if they allow it. */
  readonly askPerson: (id: MessageId) => Effect.Effect<void>
  readonly dropFile: (id: MessageId) => Effect.Effect<void>
  /** Gets the messages from before the oldest one, if there are any. */
  readonly loadOlder: Effect.Effect<void>
  /** Tells the server what is on the screen, for a chat that was connected before it was. */
  readonly seen: Effect.Effect<void>
  readonly setKeep: (keep: boolean) => Effect.Effect<void>
  /** For an own photo or round video that has none. */
  readonly addBlur: (id: MessageId, blur: string) => Effect.Effect<void>
  /** Like messages, it waits for a connection. What came of it is in the thread. */
  readonly aboutDate: (command: DateCommand) => Effect.Effect<void>
  /** Ends the chat for both people. Goes out again until the server has done it. */
  readonly leave: (goodbye: Goodbye) => Effect.Effect<void>
  /** The other person's last line was read and closed. Then the server forgets the rest too. */
  readonly closeGoodbye: Effect.Effect<void>
  /** Drops the connection and makes a new one, for when the phone wakes up. */
  readonly reconnect: Effect.Effect<void>
}

/** A phone can lose its network without noticing. An unanswered message shows it. */
const ANSWER_WITHIN = Duration.seconds(10)

/** How long a file that was sent stays on the phone if the server doesn't show it to us. */
const FILE_SHOWN_WITHIN = Duration.minutes(5)

const sendOf = ({ id, text }: PendingMessage) => ({ _tag: "Send", id, text }) as const

const isOtherDate = (before: ChatDate | null | undefined, now: ChatDate | null) =>
  before?.id !== now?.id || before?.state !== now?.state || before?.bothLiked !== now?.bothLiked

const encodeCommand = Schema.encodeEffect(ChatCommandJson)
const decodeEvent = readEvent(ChatEventJson, "Opened")

/** Keeps one chat connected until it ends or the scope closes. */
export const connectChat = Effect.fnUntraced(function* (options: {
  readonly serverUrl: string
  readonly chatId: ChatId
  readonly token: string
  /** What the app still knows of this chat. */
  readonly start: Thread
  readonly newId: () => string
  /** Whether someone can see the chat, so that what arrives counts as read. */
  readonly isVisible: () => boolean
  /** Says why the server didn't take the file, or null when it did. */
  readonly uploadFile: (
    id: MessageId,
    file: LocalFile,
    asksPerson: boolean,
  ) => Promise<FileTrouble | null>
  /** What is said in a voice message, or null when the phone can't tell. */
  readonly wordsIn: (file: LocalFile) => Promise<string | null>
  /** Keeps the file on the phone, whoever deletes it, until the function it gives back is called. */
  readonly holdFile: (file: LocalFile) => () => void
  /** Deletes the file from the phone. */
  readonly forgetFile: (file: LocalFile) => void
  /** The connection broke, or there was none. */
  readonly onLost?: Effect.Effect<void>
  /** The server didn't take a date that someone asked for without a connection. */
  readonly onLateRefusal?: (reason: DateRefusal) => void
}) {
  const thread = yield* SubscriptionRef.make(startAgain(options.start))
  const outgoing = yield* Queue.unbounded<ChatCommand>()
  /** What was said in the own voice messages, for as long as the server may not know it. */
  const words = new Map<MessageId, string>()
  const socket = yield* Socket.makeWebSocket(options.serverUrl + chatSocketPath(options.chatId), {
    protocols: [CHAT_SUBPROTOCOL, options.token],
  })

  const sendWords = Effect.gen(function* () {
    const now = yield* SubscriptionRef.get(thread)
    if (now.phase !== "open") return
    for (const { id } of withoutWords(now)) {
      const said = words.get(id)
      if (said !== undefined) yield* Queue.offer(outgoing, { _tag: "Words", id, words: said })
    }
  })

  /** Everything that the server has not heard over this connection. */
  const sendSaid = Effect.gen(function* () {
    const before = yield* SubscriptionRef.getAndUpdate(thread, saidSent)
    const missing = before.said.filter(({ sent }) => !sent)
    yield* Queue.offerAll(
      outgoing,
      missing.map(({ command }) => command),
    )
  })

  const askForOlder = Effect.gen(function* () {
    const now = yield* SubscriptionRef.get(thread)
    if (now.phase !== "open" || now.older !== "loading") return
    yield* Queue.offer(outgoing, { _tag: "Older", before: firstSeq(now) })
  })

  /** Writing it down can take longer than sending it, so the words follow the voice message. */
  const writeDown = Effect.fnUntraced(function* (id: MessageId, file: LocalFile) {
    if (file.kind !== "voice" || words.has(id)) return
    const said = yield* Effect.tryPromise(() => options.wordsIn(file)).pipe(
      Effect.tapError((error) => Effect.logWarning("A voice message was not written down", error)),
      Effect.orElseSucceed(() => null),
    )
    if (said === null) return
    words.set(id, said)
    yield* sendWords
  })

  /** The chat shows the file on the phone until it has the one from the server. */
  const isShown = (id: MessageId) =>
    SubscriptionRef.changes(thread).pipe(
      Stream.filter(({ pending }) => pending.every((message) => message.id !== id)),
      Stream.take(1),
      Stream.runDrain,
      Effect.timeoutOption(FILE_SHOWN_WITHIN),
    )

  const sendAndRead = Effect.fnUntraced(function* (
    id: MessageId,
    file: LocalFile,
    asksPerson: boolean,
  ) {
    const trouble = yield* Effect.tryPromise(() => options.uploadFile(id, file, asksPerson)).pipe(
      Effect.tapError((error) => Effect.logWarning("A file was not sent", error)),
      Effect.orElseSucceed(() => "unreachable" as const),
    )
    if (trouble !== null) {
      return yield* SubscriptionRef.update(thread, (now) => fileTrouble(now, id, trouble))
    }
    yield* Effect.all([isShown(id), writeDown(id, file)], { concurrency: "unbounded" })
    yield* sendWords
    options.forgetFile(file)
  })

  /** Once the message is in the chat, the app deletes its file, and its words need it for longer. */
  const upload = (id: MessageId, file: LocalFile, asksPerson: boolean) =>
    Effect.acquireUseRelease(
      Effect.sync(() => options.holdFile(file)),
      () => sendAndRead(id, file, asksPerson),
      (letGo) => Effect.sync(letGo),
    )

  const pendingMessage = (id: MessageId) =>
    SubscriptionRef.get(thread).pipe(
      Effect.map(({ pending }) => pending.find((message) => message.id === id)),
    )

  const retryFile = Effect.fnUntraced(function* (id: MessageId) {
    const message = yield* pendingMessage(id)
    if (!message?.file || message.trouble === null) return
    yield* SubscriptionRef.update(thread, (now) => fileTrouble(now, id, null))
    yield* upload(id, message.file, message.asksPerson === true)
  })

  /** They go on when this connection breaks. */
  const scope = yield* Effect.scope
  const retryLost = Effect.gen(function* () {
    for (const { id } of lostFiles(yield* SubscriptionRef.get(thread))) {
      yield* Effect.forkIn(retryFile(id), scope)
    }
  })

  let goodbye: Goodbye | null = null

  /** Runs one connection. Succeeds when the chat ended, fails when it was lost. */
  const connection = Effect.fnUntraced(function* (connected: Effect.Effect<void>) {
    yield* Queue.clear(outgoing)
    const reader = yield* socket.reader
    const writer = yield* socket.writer

    const sendPending = Effect.gen(function* () {
      const now = yield* SubscriptionRef.get(thread)
      if (silence(now) === null) {
        yield* Queue.offerAll(outgoing, pendingTexts(now).map(sendOf))
      }
      yield* sendSaid
      const { leaving } = now
      if (leaving !== null) {
        yield* Queue.offer(outgoing, { _tag: "Goodbye", ...goodbye, line: leaving })
      }
    })

    const confirmSeen = Effect.fnUntraced(function* (event: ChatEvent, before: Thread) {
      // While they can still say that the other one didn't come, it is needed for longer.
      if (event._tag === "SaidGoodbye" && event.date === null) {
        yield* Queue.offer(outgoing, { _tag: "GoodbyeSeen" })
      }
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
          if (event === null) continue
          const now = yield* Clock.currentTimeMillis
          const before = yield* SubscriptionRef.getAndUpdate(thread, (thread) =>
            receive(thread, event, now),
          )
          if (event._tag === "Ended") return
          if (event._tag === "Opened") {
            yield* connected
            yield* sendPending
            yield* sendWords
            yield* askForOlder
            yield* retryLost
          }
          if (event._tag === "DateRefused") {
            const isLate = before.said.some(
              ({ command, late }) =>
                late && command._tag === "AskForDate" && command.id === event.id,
            )
            if (isLate) options.onLateRefusal?.(event.reason)
          }
          if (event._tag === "SaidGoodbye") {
            yield* connected
            yield* sendSaid
          }
          if (options.isVisible()) yield* confirmSeen(event, before)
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
        if (now.leaving !== null) return now.leaving
        if (now.older === "loading") return firstSeq(now)
        const waits = now.limitedUntil !== null || silence(now) !== null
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
  const { reconnect } = yield* keepConnected(
    (connected) =>
      connection(connected).pipe(
        Effect.onError(() => SubscriptionRef.update(thread, disconnected)),
      ),
    options.onLost,
  )

  const whenOpen = (command: ChatCommand) =>
    Effect.gen(function* () {
      const { phase } = yield* SubscriptionRef.get(thread)
      if (phase === "open") yield* Queue.offer(outgoing, command)
    })

  const speak = Effect.fnUntraced(function* (command: SaidCommand) {
    const { phase } = yield* SubscriptionRef.updateAndGet(thread, (now) => say(now, command))
    if (phase === "open" || phase === "goodbye") yield* sendSaid
  })

  const closeGoodbye = Queue.offer(outgoing, { _tag: "GoodbyeSeen" }).pipe(Effect.asVoid)

  const live: LiveChat = {
    thread,
    send: Effect.fnUntraced(function* (text) {
      const message = { id: MessageId.make(options.newId()), text, file: null, trouble: null }
      const now = yield* SubscriptionRef.updateAndGet(thread, (now) => write(now, message))
      // It goes out when this person can write again.
      if (silence(now) === null) yield* whenOpen(sendOf(message))
    }),
    sendFile: Effect.fnUntraced(function* (file) {
      const id = MessageId.make(options.newId())
      yield* SubscriptionRef.update(thread, (now) =>
        write(now, { id, text: "", file, trouble: null }),
      )
      yield* upload(id, file, false)
    }),
    retryFile,
    askPerson: Effect.fnUntraced(function* (id) {
      yield* SubscriptionRef.update(thread, (now) => askPerson(now, id))
      yield* retryFile(id)
    }),
    dropFile: Effect.fnUntraced(function* (id) {
      const message = yield* pendingMessage(id)
      yield* SubscriptionRef.update(thread, (now) => drop(now, id))
      if (message?.file) options.forgetFile(message.file)
    }),
    loadOlder: Effect.gen(function* () {
      const before = yield* SubscriptionRef.getAndUpdate(thread, wantOlder)
      if (before.older === "more") yield* askForOlder
    }),
    seen: Effect.gen(function* () {
      if (!options.isVisible()) return
      const now = yield* SubscriptionRef.get(thread)
      if (now.phase === "goodbye" && now.left === null) yield* closeGoodbye
      yield* whenOpen({ _tag: "Read", seq: lastSeq(now) })
    }),
    addBlur: (id, blur) => whenOpen({ _tag: "Blur", id, blur }),
    setKeep: (keep) => speak({ _tag: "Keep", keep }),
    aboutDate: speak,
    leave: Effect.fnUntraced(function* (said) {
      goodbye = said
      yield* SubscriptionRef.update(thread, (now) => leave(now, said.line))
      yield* whenOpen({ _tag: "Goodbye", ...said })
    }),
    closeGoodbye,
    reconnect,
  }
  return live
})
