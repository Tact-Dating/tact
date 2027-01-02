import { assert, it } from "@effect/vitest"
import {
  type ChatCommand,
  ChatCommandJson,
  type ChatDate,
  type ChatEvent,
  ChatEventJson,
  ChatId,
  type ChatPhotoRefusal,
  DateId,
  MessageId,
  UserId,
} from "@tact/api"
import { Effect, Layer, Schema, SubscriptionRef } from "effect"
import * as Socket from "effect/socket/Socket"
import { TestClock } from "effect/testing"
import { makeInUse } from "../src/chat/inUse.ts"
import { connectChat } from "../src/chat/liveChat.ts"
import { emptyThread, type Thread, write } from "../src/chat/thread.ts"

class FakeSocket extends EventTarget {
  readyState = 0
  readonly commands: Array<ChatCommand> = []
  /** Up to where the phone said that messages were seen. */
  readonly read: Array<number> = []

  accept() {
    this.readyState = 1
    this.dispatchEvent(new Event("open"))
  }
  deliver(event: ChatEvent) {
    const data = Schema.encodeSync(ChatEventJson)(event)
    this.dispatchEvent(new MessageEvent("message", { data }))
  }
  send(data: string) {
    const command = Schema.decodeUnknownSync(ChatCommandJson)(data)
    if (command._tag === "Read") this.read.push(command.seq)
    else this.commands.push(command)
  }
  close(code = 1000) {
    if (this.readyState === 3) return
    this.readyState = 3
    this.dispatchEvent(Object.assign(new Event("close"), { code, reason: "" }))
  }
}

const opened: Extract<ChatEvent, { _tag: "Opened" }> = {
  _tag: "Opened",
  me: UserId.make("eu_user_a0000000-0000-4000-8000-000000000001"),
  peer: { id: UserId.make("eu_user_a0000000-0000-4000-8000-000000000002"), name: "Marek" },
  status: {
    endsAt: 1000,
    keptBy: [],
    paused: false,
    datesGoOn: false,
    noDates: [],
    waitsFor: null,
    date: null,
  },
  messages: [],
  hasOlder: false,
  outcome: null,
  receipts: { arrived: 0, read: 0 },
}

const settle = TestClock.adjust(1)

const startWith = Effect.fnUntraced(function* (begin: Thread) {
  const sockets: Array<FakeSocket> = []
  const webSockets = Layer.succeed(Socket.WebSocketConstructor, () => {
    const socket = new FakeSocket()
    sockets.push(socket)
    return socket as unknown as WebSocket
  })
  const screen = { visible: true }
  const files = {
    answer: null as ChatPhotoRefusal | null | "no network",
    sent: [] as Array<MessageId>,
    asksPerson: false,
    forgotten: [] as Array<string>,
    words: null as string | null,
    /** Writing down takes until then. */
    slowly: null as Promise<void> | null,
  }
  const inUse = makeInUse((uri) => files.forgotten.push(uri))
  const live = yield* connectChat({
    serverUrl: "ws://server",
    chatId: ChatId.make("eu_chat_0b0e7a52-6c1b-4a53-9d5c-0d2f5f0d1a01"),
    token: "token",
    start: begin,
    newId: () => crypto.randomUUID(),
    isVisible: () => screen.visible,
    uploadFile: async (id, _, asksPerson) => {
      if (files.answer === "no network") throw new Error("No network")
      files.sent.push(id)
      files.asksPerson = asksPerson
      return files.answer
    },
    wordsIn: async ({ uri }) => {
      if (files.slowly !== null) await files.slowly
      return files.forgotten.includes(uri) ? null : files.words
    },
    holdFile: ({ uri }) => inUse.use(uri),
    forgetFile: ({ uri }) => inUse.forget(uri),
  }).pipe(Effect.provide(webSockets))
  yield* settle
  const openWith = Effect.fnUntraced(function* (messages: typeof opened.messages) {
    const socket = sockets.at(-1) as FakeSocket
    socket.accept()
    yield* settle
    socket.deliver({ ...opened, messages })
    yield* settle
    return socket
  })
  const open = openWith([])
  const phase = Effect.map(SubscriptionRef.get(live.thread), (thread) => thread.phase)
  return { live, sockets, open, openWith, phase, screen, files, inUse }
})
const start = startWith(emptyThread)

it.effect("sends what was written before the app was closed, and reads nothing for them", () =>
  Effect.gen(function* () {
    const id = MessageId.make(crypto.randomUUID())
    const text = { id, text: "Still there?", file: null, trouble: null }
    const { live, openWith, screen } = yield* startWith(write(emptyThread, text))
    screen.visible = false
    const answer = { photo: null, clip: null, sentAt: 1, from: opened.peer.id, text: "Hey" }
    const socket = yield* openWith([{ ...answer, id: MessageId.make(crypto.randomUUID()), seq: 7 }])
    assert.deepStrictEqual(socket.commands, [{ _tag: "Send", id, text: "Still there?" }])
    assert.deepStrictEqual(socket.read, [])

    screen.visible = true
    yield* live.seen
    yield* settle
    assert.deepStrictEqual(socket.read, [7])
  }).pipe(Effect.scoped),
)

it.effect("sends an unconfirmed message again after the connection drops", () =>
  Effect.gen(function* () {
    const { live, open, phase } = yield* start
    const first = yield* open
    yield* live.send("Hi")
    yield* settle
    assert.strictEqual(first.commands.length, 1)

    first.close(1006)
    yield* settle
    assert.strictEqual(yield* phase, "connecting")
    yield* live.send("Still there?")
    yield* TestClock.adjust("1 second")
    const second = yield* open
    assert.deepStrictEqual(
      second.commands.map((command) => command._tag === "Send" && command.text),
      ["Hi", "Still there?"],
    )
    assert.deepStrictEqual(second.commands[0], first.commands[0])
  }).pipe(Effect.scoped),
)

it.effect("reconnects when a message gets no answer", () =>
  Effect.gen(function* () {
    const { live, sockets, open } = yield* start
    yield* open
    yield* live.send("Hi")
    yield* TestClock.adjust("25 seconds")
    assert.isAbove(sockets.length, 1)
  }).pipe(Effect.scoped),
)

it.effect("keeps a refused message and sends it when the limit is over", () =>
  Effect.gen(function* () {
    const { live, sockets, open } = yield* start
    const socket = yield* open
    yield* live.send("Hi")
    yield* live.send("Hello?")
    yield* settle
    for (const command of [...socket.commands]) {
      if (command._tag !== "Send") continue
      socket.deliver({ _tag: "SendRefused", id: command.id, retryAfter: 40_000 })
    }
    yield* settle
    const limited = yield* SubscriptionRef.get(live.thread)
    assert.isNotNull(limited.limitedUntil)
    assert.strictEqual(limited.pending.length, 2)

    yield* TestClock.adjust("39 seconds")
    assert.strictEqual(socket.commands.length, 2)
    yield* TestClock.adjust("1 second")
    assert.isNull((yield* SubscriptionRef.get(live.thread)).limitedUntil)
    assert.deepStrictEqual(socket.commands.slice(2), socket.commands.slice(0, 2))
    // Waiting for the limit is not a lost connection.
    assert.strictEqual(sockets.length, 1)
  }).pipe(Effect.scoped),
)

it.effect("holds a message back while the chat is paused", () =>
  Effect.gen(function* () {
    const { live, sockets, open } = yield* start
    const socket = yield* open
    const status = {
      endsAt: 1000,
      keptBy: [],
      paused: true,
      datesGoOn: false,
      noDates: [],
      waitsFor: null,
      date: null,
    }
    yield* live.send("Hi")
    socket.deliver({ _tag: "StatusChanged", status })
    yield* TestClock.adjust("1 hour")
    // Waiting is not a lost connection.
    assert.strictEqual(sockets.length, 1)
    assert.strictEqual(socket.commands.length, 1)
    socket.deliver({ _tag: "StatusChanged", status: { ...status, paused: false } })
    yield* settle
    assert.deepStrictEqual(socket.commands[1], socket.commands[0])
  }).pipe(Effect.scoped),
)

it.effect("stops for good when the chat ends", () =>
  Effect.gen(function* () {
    const { sockets, open, phase } = yield* start
    const socket = yield* open
    socket.deliver({ _tag: "Ended" })
    yield* TestClock.adjust("1 hour")
    assert.strictEqual(yield* phase, "ended")
    assert.strictEqual(sockets.length, 1)
  }).pipe(Effect.scoped),
)

const theirs = (seq: number): ChatEvent => ({
  _tag: "MessageAdded",
  message: {
    id: MessageId.make(crypto.randomUUID()),
    seq,
    from: UserId.make("eu_user_a0000000-0000-4000-8000-000000000002"),
    text: "Hi",
    photo: null,
    clip: null,
    sentAt: seq,
  },
})

it.effect("tells the server what was seen, but not with the phone in a pocket", () =>
  Effect.gen(function* () {
    const { open, screen } = yield* start
    const socket = yield* open
    socket.deliver(theirs(1))
    yield* settle
    assert.deepStrictEqual(socket.read, [0, 1])
    screen.visible = false
    socket.deliver(theirs(2))
    yield* settle
    assert.deepStrictEqual(socket.read, [0, 1])
  }).pipe(Effect.scoped),
)

it.effect("says goodbye again after the connection drops, until the chat is over", () =>
  Effect.gen(function* () {
    const { live, open } = yield* start
    const first = yield* open
    first.close(1006)
    yield* settle
    yield* live.leave({ line: "badTime", warned: true })
    yield* TestClock.adjust("1 second")
    const second = yield* open
    assert.deepStrictEqual(second.commands, [{ _tag: "Goodbye", line: "badTime", warned: true }])
    second.deliver({ _tag: "Ended" })
    yield* settle
    assert.deepInclude(yield* SubscriptionRef.get(live.thread), {
      phase: "ended",
      leaving: "badTime",
    })
  }).pipe(Effect.scoped),
)

it.effect("shows a goodbye also after the chat is gone", () =>
  Effect.gen(function* () {
    const { live, open, sockets } = yield* start
    const socket = yield* open
    const peer = { id: UserId.make("eu_user_a0000000-0000-4000-8000-000000000002"), name: "Marek" }
    socket.deliver({ _tag: "SaidGoodbye", peer, line: "noMatch", date: null })
    yield* settle
    assert.deepStrictEqual(socket.commands, [{ _tag: "GoodbyeSeen" }])
    socket.deliver({ _tag: "Ended" })
    yield* TestClock.adjust("1 hour")
    assert.deepInclude(yield* SubscriptionRef.get(live.thread), {
      phase: "goodbye",
      goodbye: "noMatch",
    })
    assert.strictEqual(sockets.length, 1)
  }).pipe(Effect.scoped),
)

it.effect("sends nothing after a note until the other person answered", () =>
  Effect.gen(function* () {
    const { live, open } = yield* start
    const socket = yield* open
    const sent = socket.commands.length
    const status = {
      endsAt: 1000,
      keptBy: [],
      paused: false,
      datesGoOn: false,
      noDates: [],
      date: null,
      waitsFor: UserId.make("eu_user_a0000000-0000-4000-8000-000000000002"),
    }
    socket.deliver({ _tag: "StatusChanged", status })
    yield* settle
    yield* live.send("Hi again")
    yield* TestClock.adjust("1 minute")
    assert.strictEqual(socket.commands.length, sent)
    socket.deliver({ _tag: "StatusChanged", status: { ...status, waitsFor: null } })
    yield* settle
    assert.strictEqual(socket.commands.length, sent + 1)
  }).pipe(Effect.scoped),
)

const picture = { kind: "photo", uri: "file://evening.jpg", width: 1200, height: 1600 } as const

it.effect("shows a photo until the server has it, and then deletes it from the phone", () =>
  Effect.gen(function* () {
    const { live, sockets, open, files } = yield* start
    const socket = yield* open
    yield* Effect.forkChild(live.sendFile(picture))
    yield* TestClock.adjust("1 minute")
    // It goes another way than texts, and waiting for it is no lost connection.
    assert.deepStrictEqual(socket.commands, [])
    assert.strictEqual(sockets.length, 1)
    const [waiting] = (yield* SubscriptionRef.get(live.thread)).pending
    if (waiting === undefined) return assert.fail("The photo is not shown")
    assert.deepInclude(waiting, { file: picture, trouble: null })
    assert.deepInclude(files, { sent: [waiting.id], forgotten: [] })

    socket.deliver({
      _tag: "MessageAdded",
      message: {
        id: waiting.id,
        seq: 1,
        from: UserId.make("eu_user_a0000000-0000-4000-8000-000000000001"),
        text: "",
        photo: { state: "shown", width: 1200, height: 1600, path: "/photo", blur: null },
        clip: null,
        sentAt: 1,
      },
    })
    yield* settle
    const thread = yield* SubscriptionRef.get(live.thread)
    assert.strictEqual(thread.pending.length, 0)
    assert.strictEqual(thread.messages[0]?.photo?.path, "/photo")
    assert.deepStrictEqual(files.forgotten, [picture.uri])
  }).pipe(Effect.scoped),
)

it.effect("says why a photo was not sent, and tries again only when asked", () =>
  Effect.gen(function* () {
    const { live, open, files } = yield* start
    yield* open
    const waiting = Effect.map(SubscriptionRef.get(live.thread), ({ pending }) => pending[0])
    files.answer = "no network"
    yield* live.sendFile(picture)
    const lost = yield* waiting
    assert.strictEqual(lost?.trouble, "unreachable")
    if (lost === undefined) return assert.fail("The photo is gone")

    files.answer = "refused"
    yield* live.retryFile(lost.id)
    assert.deepStrictEqual(files.sent, [lost.id])
    assert.strictEqual((yield* waiting)?.trouble, "refused")
    yield* live.dropFile(lost.id)
    assert.isUndefined(yield* waiting)
    assert.deepStrictEqual(files.forgotten, [picture.uri])
  }).pipe(Effect.scoped),
)

it.effect("asks a person about a refused photo, also after the network was gone", () =>
  Effect.gen(function* () {
    const { live, open, files } = yield* start
    yield* open
    const waiting = Effect.map(SubscriptionRef.get(live.thread), ({ pending }) => pending[0])
    files.answer = "refused"
    yield* live.sendFile(picture)
    assert.isFalse(files.asksPerson)
    const refused = yield* waiting
    if (refused === undefined) return assert.fail("The photo is gone")

    files.answer = "no network"
    yield* live.askPerson(refused.id)
    assert.strictEqual((yield* waiting)?.trouble, "unreachable")
    files.answer = "notNow"
    yield* live.retryFile(refused.id)
    assert.isTrue(files.asksPerson)
    assert.deepStrictEqual(files.sent, [refused.id, refused.id])
  }).pipe(Effect.scoped),
)

const voice = { kind: "voice", uri: "file://voice.m4a", seconds: 4, bars: "0384" } as const

it.effect("sends what was said in a voice message once it is written down", () =>
  Effect.gen(function* () {
    const { live, open, openWith, files } = yield* start
    const first = yield* open
    files.words = "See you there"
    yield* Effect.forkChild(live.sendFile(voice))
    yield* settle
    const [waiting] = (yield* SubscriptionRef.get(live.thread)).pending
    if (waiting === undefined) return assert.fail("The voice message is not shown")
    // The server can't take the words before it has shown the message.
    assert.deepStrictEqual(first.commands, [])

    first.deliver({
      _tag: "MessageAdded",
      message: {
        id: waiting.id,
        seq: 1,
        from: UserId.make("eu_user_a0000000-0000-4000-8000-000000000001"),
        text: "",
        photo: null,
        clip: {
          blur: null,
          kind: "voice",
          state: "shown",
          seconds: 4,
          bars: "0384",
          words: null,
          path: "/clip",
        },
        sentAt: 1,
      },
    })
    yield* settle
    const command = { _tag: "Words", id: waiting.id, words: "See you there" } as const
    assert.deepStrictEqual(first.commands, [command])
    assert.deepStrictEqual(files.forgotten, [voice.uri])

    // They got lost on the way.
    first.close(1006)
    yield* TestClock.adjust("1 second")
    const { messages } = yield* SubscriptionRef.get(live.thread)
    const second = yield* openWith(messages)
    assert.deepStrictEqual(second.commands, [command])
  }).pipe(Effect.scoped),
)

it.effect("still has the file for the words when the message is in the chat already", () =>
  Effect.gen(function* () {
    const { live, open, files, inUse } = yield* start
    const socket = yield* open
    files.words = "See you there"
    const written = Promise.withResolvers<void>()
    files.slowly = written.promise
    yield* Effect.forkChild(live.sendFile(voice))
    yield* settle
    const [waiting] = (yield* SubscriptionRef.get(live.thread)).pending
    if (waiting === undefined) return assert.fail("The voice message is not shown")
    socket.deliver({
      _tag: "MessageAdded",
      message: {
        id: waiting.id,
        seq: 1,
        from: UserId.make("eu_user_a0000000-0000-4000-8000-000000000001"),
        text: "",
        photo: null,
        clip: {
          blur: null,
          kind: "voice",
          state: "shown",
          seconds: 4,
          bars: "0384",
          words: null,
          path: "/clip",
        },
        sentAt: 1,
      },
    })
    yield* settle
    // As KeepChats does with the files of messages that don't wait any more.
    inUse.forget(voice.uri)
    assert.deepStrictEqual(files.forgotten, [])

    written.resolve()
    yield* Effect.promise(() => new Promise((resolve) => setImmediate(resolve)))
    yield* settle
    assert.deepStrictEqual(socket.commands[0], {
      _tag: "Words",
      id: waiting.id,
      words: "See you there",
    })
    assert.deepStrictEqual(files.forgotten, [voice.uri])
  }).pipe(Effect.scoped),
)

it.effect("does not write down a round video", () =>
  Effect.gen(function* () {
    const { live, open, files } = yield* start
    const socket = yield* open
    files.words = "See you there"
    yield* Effect.forkChild(live.sendFile({ ...voice, kind: "circle", bars: "" }))
    yield* settle
    const [waiting] = (yield* SubscriptionRef.get(live.thread)).pending
    if (waiting === undefined) return assert.fail("The round video is not shown")
    socket.deliver({
      _tag: "MessageAdded",
      message: {
        id: waiting.id,
        seq: 1,
        from: UserId.make("eu_user_a0000000-0000-4000-8000-000000000001"),
        text: "",
        photo: null,
        clip: {
          kind: "circle",
          state: "shown",
          seconds: 4,
          bars: "",
          words: null,
          path: "/clip",
          blur: null,
        },
        sentAt: 1,
      },
    })
    yield* settle
    assert.deepStrictEqual(socket.commands, [])
    assert.deepStrictEqual(files.forgotten, [voice.uri])
  }).pipe(Effect.scoped),
)

it.effect("asks for older messages once, and again after the connection drops", () =>
  Effect.gen(function* () {
    const { live, sockets } = yield* start
    const messages = [
      {
        id: MessageId.make(crypto.randomUUID()),
        seq: 9,
        from: opened.peer.id,
        text: "Hi",
        photo: null,
        clip: null,
        sentAt: 1,
      },
    ]
    const connect = Effect.gen(function* () {
      const socket = sockets.at(-1) as FakeSocket
      socket.accept()
      yield* settle
      socket.deliver({ ...opened, messages, hasOlder: true })
      yield* settle
      return socket
    })
    const first = yield* connect
    yield* live.loadOlder
    yield* live.loadOlder
    yield* settle
    assert.deepStrictEqual(first.commands, [{ _tag: "Older", before: 9 }])

    first.close(1006)
    yield* TestClock.adjust("1 second")
    const second = yield* connect
    assert.deepStrictEqual(second.commands, [{ _tag: "Older", before: 9 }])
    second.deliver({ _tag: "OlderMessages", before: 9, messages: [], hasOlder: false })
    yield* settle
    yield* live.loadOlder
    yield* settle
    assert.lengthOf(second.commands, 1)
  }).pipe(Effect.scoped),
)

it.effect("keeps a goodbye open while someone waits at the date", () =>
  Effect.gen(function* () {
    const { live, open } = yield* start
    const socket = yield* open
    const me = UserId.make("eu_user_a0000000-0000-4000-8000-000000000001")
    const peer = { id: UserId.make("eu_user_a0000000-0000-4000-8000-000000000002"), name: "Marek" }
    const id = DateId.make("00000000-0000-4000-8000-000000000001")
    const date: ChatDate = {
      id,
      startsAt: 1000,
      idea: "coffee",
      place: "",
      spot: { latitude: 52.2, longitude: 21 },
      askedBy: me,
      state: "agreed",
      endedBy: null,
      after: 0,
      stillOnFrom: null,
      coming: [],
      hereBy: [me],
      waiting: { by: me, until: 1000 },
      howFrom: null,
      times: [],
      instead: false,
      bothLiked: false,
    }
    const goodbye = { _tag: "SaidGoodbye", peer, line: "noMatch" } as const
    socket.deliver({ ...goodbye, date })
    yield* settle
    assert.deepStrictEqual(socket.commands, [])
    yield* live.aboutDate({ _tag: "TheyDidNotCome", id })
    yield* settle
    assert.deepStrictEqual(socket.commands, [{ _tag: "TheyDidNotCome", id }])
    socket.deliver({ ...goodbye, date: null })
    yield* settle
    assert.deepStrictEqual(socket.commands.at(-1), { _tag: "GoodbyeSeen" })
  }).pipe(Effect.scoped),
)
