import { assert, it } from "@effect/vitest"
import {
  type ChatCommand,
  ChatCommandJson,
  type ChatEvent,
  ChatEventJson,
  ChatId,
  MessageId,
  UserId,
} from "@tact/api"
import { Effect, Layer, Schema, SubscriptionRef } from "effect"
import * as Socket from "effect/socket/Socket"
import { TestClock } from "effect/testing"
import { connectChat } from "../src/chat/liveChat.ts"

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

const opened: ChatEvent = {
  _tag: "Opened",
  me: UserId.make("eu_a0000000-0000-4000-8000-000000000001"),
  peer: { id: UserId.make("eu_a0000000-0000-4000-8000-000000000002"), name: "Marek" },
  status: { endsAt: 1000, keptBy: [], paused: false, waitsFor: null },
  messages: [],
}

const settle = TestClock.adjust(1)

const start = Effect.gen(function* () {
  const sockets: Array<FakeSocket> = []
  const webSockets = Layer.succeed(Socket.WebSocketConstructor, () => {
    const socket = new FakeSocket()
    sockets.push(socket)
    return socket as unknown as WebSocket
  })
  const screen = { visible: true }
  const live = yield* connectChat({
    serverUrl: "ws://server",
    chatId: ChatId.make("eu_0b0e7a52-6c1b-4a53-9d5c-0d2f5f0d1a01"),
    token: "token",
    newId: () => crypto.randomUUID(),
    isVisible: () => screen.visible,
  }).pipe(Effect.provide(webSockets))
  yield* settle
  const open = Effect.gen(function* () {
    const socket = sockets.at(-1) as FakeSocket
    socket.accept()
    yield* settle
    socket.deliver(opened)
    yield* settle
    return socket
  })
  const phase = Effect.map(SubscriptionRef.get(live.thread), (thread) => thread.phase)
  return { live, sockets, open, phase, screen }
})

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
    const status = { endsAt: 1000, keptBy: [], paused: true, waitsFor: null }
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
    from: UserId.make("eu_a0000000-0000-4000-8000-000000000002"),
    text: "Hi",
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
    yield* live.leave("badTime")
    yield* TestClock.adjust("1 second")
    const second = yield* open
    assert.deepStrictEqual(second.commands, [{ _tag: "Goodbye", line: "badTime" }])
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
    const peer = { id: UserId.make("eu_a0000000-0000-4000-8000-000000000002"), name: "Marek" }
    socket.deliver({ _tag: "SaidGoodbye", peer, line: "noMatch" })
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
      waitsFor: UserId.make("eu_a0000000-0000-4000-8000-000000000002"),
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
