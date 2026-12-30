import { assert, it } from "@effect/vitest"
import {
  ChatClose,
  ChatId,
  type ChatNews,
  type InboxEvent,
  InboxEventJson,
  UserId,
} from "@tact/api"
import { Effect, Layer, Schema, SubscriptionRef } from "effect"
import * as Socket from "effect/socket/Socket"
import { TestClock } from "effect/testing"
import { openUntil } from "../src/chat/timeLeft.ts"
import { connectInbox } from "../src/inbox/liveInbox.ts"
import {
  countOf,
  emptyInbox,
  endOf,
  hasNews,
  lineOf,
  listChats,
  nextDate,
  notListed,
  receive,
} from "../src/inbox/news.ts"
import { en } from "../src/texts/en.ts"

const HOUR = 3_600_000
const idOf = (n: number) => ChatId.make(`eu_chat_0b0e7a52-6c1b-4a53-9d5c-0d2f5f0d1a0${n}`)
const news = (n: number, more: Partial<ChatNews> = {}): ChatNews => ({
  id: idOf(n),
  unread: 0,
  newest: 0,
  isNew: false,
  yourTurn: false,
  saidGoodbye: false,
  changedAt: n,
  endsAt: 24 * HOUR,
  date: null,
  ...more,
})
const summary = (n: number, endsAt: number | null = 24 * HOUR) => ({
  id: idOf(n),
  peer: { id: UserId.make(`eu_user_a0000000-0000-4000-8000-00000000000${n}`), name: `Person ${n}` },
  photo: null,
  about: null,
  endsAt,
})
const inboxWith = (...chats: Array<ChatNews>) => receive(emptyInbox, { _tag: "Inbox", chats })

it("finds the chat of the next date that both agreed on", () => {
  const inbox = inboxWith(
    news(1, { date: { startsAt: 9, asks: null } }),
    news(2, { date: { startsAt: 5, asks: "stillOn" } }),
    news(3, { date: { startsAt: 4, asks: "answer" } }),
    news(4, { date: { startsAt: 1, asks: "howItWent" } }),
    news(5),
  )
  assert.strictEqual(nextDate(inbox, 2), idOf(2))
  assert.strictEqual(nextDate(inbox, 5), idOf(1))
  assert.strictEqual(nextDate(inbox, 9), null)
})

it("puts the chat with the latest change first, and leaves out what is over", () => {
  const inbox = receive(
    inboxWith(news(1, { changedAt: 9 }), news(2), news(3, { endsAt: 5 }), news(4)),
    { _tag: "ChatGone", id: idOf(4) },
  )
  const all = [1, 2, 3, 4, 5].map((n) => summary(n))
  assert.deepStrictEqual(
    listChats(all, inbox, 10).map(({ chat }) => chat.id),
    [idOf(1), idOf(2), idOf(5)],
  )
  assert.deepStrictEqual(notListed([summary(1)], inbox), [idOf(2), idOf(3)])
})

it("counts what there is to see", () => {
  assert.strictEqual(countOf(undefined), 0)
  assert.strictEqual(countOf(news(1, { unread: 3, isNew: true })), 3)
  assert.strictEqual(countOf(news(1, { isNew: true })), 1)
  assert.strictEqual(countOf(news(1, { saidGoodbye: true })), 1)
  assert.strictEqual(countOf(news(1, { date: { startsAt: 1, asks: "howItWent" } })), 1)
  assert.strictEqual(countOf(news(1, { date: { startsAt: 1, asks: null } })), 0)
  assert.isFalse(hasNews(inboxWith(news(1, { yourTurn: true })), 0))
  assert.isTrue(hasNews(inboxWith(news(1), news(2, { unread: 1 })), 0))
  assert.isFalse(hasNews(inboxWith(news(1, { unread: 1 })), 24 * HOUR))
})

it("says what a chat waits for", () => {
  const line = (more: Partial<ChatNews>) => {
    const its = news(1, more)
    return lineOf({ chat: summary(1), news: its, endsAt: its.endsAt }, 0, en)
  }
  const below = (more: Partial<ChatNews>) => {
    const its = news(1, more)
    return endOf({ chat: summary(1), news: its, endsAt: its.endsAt }, 0, en)
  }
  const until = openUntil(24 * HOUR, 0, en)
  assert.strictEqual(line({ yourTurn: true }), "Your turn")
  assert.strictEqual(line({ yourTurn: true, unread: 2 }), "2 new messages. Your turn.")
  assert.strictEqual(line({ yourTurn: true, unread: 1 }), "1 new message. Your turn.")
  assert.strictEqual(below({ yourTurn: true }), until)
  assert.strictEqual(below({}), null)
  assert.strictEqual(below({ saidGoodbye: true }), "Tap to read it")
  assert.strictEqual(below({ endsAt: null }), "No end time")
  assert.strictEqual(line({ endsAt: null }), "You both keep this chat")
  assert.strictEqual(line({ saidGoodbye: true }), "Said goodbye")
  assert.strictEqual(line({}), until)
  assert.strictEqual(line({ isNew: true }), "You like each other")
  assert.strictEqual(below({ isNew: true }), until)
  assert.strictEqual(line({ isNew: true, silence: "waiting" }), until)
  assert.strictEqual(line({ isNew: true, yourTurn: true, unread: 1 }), "1 new message. Your turn.")
  const startsAt = new Date(2026, 11, 26, 11).getTime()
  // The time stands still, or they meet in ten days. Both move the end weeks away.
  const endsAt = 20 * 24 * HOUR
  assert.strictEqual(line({ endsAt }), en.chats.paused)
  assert.strictEqual(below({ endsAt }), null)
  assert.strictEqual(below({ endsAt, date: { startsAt, asks: null } }), en.dates.openUntil)
  assert.strictEqual(below({ date: { startsAt, asks: "answer" } }), until)
  assert.strictEqual(line({ endsAt, date: { startsAt, asks: "stillOn" } }), en.dates.stillOn)
  assert.strictEqual(line({ date: { startsAt, asks: null } }), en.dates.listed("Sat 26, 11:00"))
  assert.strictEqual(line({ date: { startsAt, asks: "stillOn" } }), en.dates.stillOn)
  assert.strictEqual(
    line({ date: { startsAt, asks: "answer" }, saidGoodbye: true }),
    "Said goodbye",
  )
})

class FakeSocket extends EventTarget {
  readyState = 0
  pings = 0
  accept() {
    this.readyState = 1
    this.dispatchEvent(new Event("open"))
  }
  deliver(data: string) {
    this.dispatchEvent(new MessageEvent("message", { data }))
  }
  tell(event: InboxEvent) {
    this.deliver(Schema.encodeSync(InboxEventJson)(event))
  }
  send() {
    this.pings += 1
  }
  close(code = 1000) {
    if (this.readyState === 3) return
    this.readyState = 3
    this.dispatchEvent(Object.assign(new Event("close"), { code, reason: "" }))
  }
}

it.effect("stays connected while the server answers, and starts over when it doesn't", () =>
  Effect.gen(function* () {
    const sockets: Array<FakeSocket> = []
    const webSockets = Layer.succeed(Socket.WebSocketConstructor, () => {
      const socket = new FakeSocket()
      sockets.push(socket)
      return socket as unknown as WebSocket
    })
    const live = yield* connectInbox({
      start: emptyInbox,
      serverUrl: "ws://server",
      token: "token",
      onSignedOutElsewhere: Effect.void,
    }).pipe(Effect.provide(webSockets))
    yield* TestClock.adjust(1)
    const [first] = sockets as [FakeSocket]
    first.accept()
    first.tell({ _tag: "Inbox", chats: [news(1)] })
    for (let n = 0; n < 5; n++) {
      yield* TestClock.adjust("30 seconds")
      first.deliver("pong")
    }
    assert.strictEqual(sockets.length, 1)
    assert.isAbove(first.pings, 3)

    yield* TestClock.adjust("90 seconds")
    assert.isAbove(sockets.length, 1)
    // What was known stays on the screen in the meantime.
    assert.strictEqual((yield* SubscriptionRef.get(live.inbox)).news.size, 1)
  }).pipe(Effect.scoped),
)

it.effect("says when the own profile has changed, and when it may have, after a break", () =>
  Effect.gen(function* () {
    const sockets: Array<FakeSocket> = []
    const webSockets = Layer.succeed(Socket.WebSocketConstructor, () => {
      const socket = new FakeSocket()
      sockets.push(socket)
      return socket as unknown as WebSocket
    })
    const told: Array<string> = []
    const live = yield* connectInbox({
      start: emptyInbox,
      serverUrl: "ws://server",
      token: "token",
      onSignedOutElsewhere: Effect.void,
      onConnected: Effect.sync(() => void told.push("connected")),
      onProfileChanged: Effect.sync(() => void told.push("changed")),
    }).pipe(Effect.provide(webSockets))
    yield* TestClock.adjust(1)
    sockets[0]?.accept()
    sockets[0]?.tell({ _tag: "Inbox", chats: [news(1)] })
    sockets[0]?.tell({ _tag: "ProfileChanged" })
    yield* TestClock.adjust(1)
    assert.deepStrictEqual(told, ["connected", "changed"])
    assert.strictEqual((yield* SubscriptionRef.get(live.inbox)).news.size, 1)
    sockets[0]?.close(1006)
    yield* TestClock.adjust("1 second")
    sockets[1]?.accept()
    sockets[1]?.tell({ _tag: "Inbox", chats: [] })
    yield* TestClock.adjust(1)
    assert.deepStrictEqual(told, ["connected", "changed", "connected"])
  }).pipe(Effect.scoped),
)

it.effect("says so when the server closes it because the other phones were signed out", () =>
  Effect.gen(function* () {
    const sockets: Array<FakeSocket> = []
    const webSockets = Layer.succeed(Socket.WebSocketConstructor, () => {
      const socket = new FakeSocket()
      sockets.push(socket)
      return socket as unknown as WebSocket
    })
    let told = 0
    yield* connectInbox({
      start: emptyInbox,
      serverUrl: "ws://server",
      token: "token",
      onSignedOutElsewhere: Effect.sync(() => {
        told += 1
      }),
    }).pipe(Effect.provide(webSockets))
    yield* TestClock.adjust(1)
    sockets[0]?.accept()
    yield* TestClock.adjust(1)
    sockets[0]?.close(1006)
    yield* TestClock.adjust("1 second")
    assert.strictEqual(told, 0)
    sockets[1]?.accept()
    yield* TestClock.adjust(1)
    sockets[1]?.close(ChatClose.signedOutElsewhere)
    yield* TestClock.adjust("2 seconds")
    assert.strictEqual(told, 1)
    // The phone that is still signed in connects again.
    assert.strictEqual(sockets.length, 3)
  }).pipe(Effect.scoped),
)

it.effect("says once what has arrived, and again after it didn't get through", () =>
  Effect.gen(function* () {
    const sockets: Array<FakeSocket> = []
    const webSockets = Layer.succeed(Socket.WebSocketConstructor, () => {
      const socket = new FakeSocket()
      sockets.push(socket)
      return socket as unknown as WebSocket
    })
    const said: Array<ReadonlyArray<{ id: ChatId; seq: number }>> = []
    let works = true
    yield* connectInbox({
      start: inboxWith(news(4, { unread: 1, newest: 1 })),
      serverUrl: "ws://server",
      token: "token",
      onSignedOutElsewhere: Effect.void,
      isOnScreen: (id) => id === idOf(3),
      sayArrived: (chats) =>
        Effect.suspend(() => {
          said.push(chats)
          return works ? Effect.void : Effect.fail("No network")
        }),
    }).pipe(Effect.provide(webSockets))
    yield* TestClock.adjust(1)
    const [socket] = sockets as [FakeSocket]
    socket.accept()
    const unread = (n: number, newest: number) => news(n, { unread: 1, newest })
    const tell = (chat: ChatNews) => {
      socket.tell({ _tag: "ChatChanged", chat })
      return TestClock.adjust(1)
    }
    // Nothing is new in the second one, and the third is on the screen.
    socket.tell({ _tag: "Inbox", chats: [unread(1, 5), news(2, { newest: 3 }), unread(3, 2)] })
    yield* TestClock.adjust(1)
    yield* tell(unread(1, 5))
    assert.deepStrictEqual(said, [[{ id: idOf(1), seq: 5 }]])

    works = false
    yield* tell(unread(1, 6))
    works = true
    yield* tell(unread(2, 4))
    assert.deepStrictEqual(said.slice(1), [
      [{ id: idOf(1), seq: 6 }],
      [
        { id: idOf(1), seq: 6 },
        { id: idOf(2), seq: 4 },
      ],
    ])
  }).pipe(Effect.scoped),
)
