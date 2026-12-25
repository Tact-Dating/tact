import { ChatId, MESSAGES_AT_ONCE, MessageId, UserId } from "@tact/api"
import { expect, it } from "vitest"
import { keepOpen, type Remembered, remember, startOf } from "../src/chat/remembered.ts"
import { disconnected, emptyThread, leave, receive, type Thread } from "../src/chat/thread.ts"
import { emptyInbox, type Inbox, type ListedChat } from "../src/inbox/news.ts"

const me = UserId.make("eu_user_a0000000-0000-4000-8000-000000000001")
const them = UserId.make("eu_user_a0000000-0000-4000-8000-000000000002")
const id = ChatId.make("eu_chat_a0000000-0000-4000-8000-000000000003")
const peer = { id: them, name: "Marek" }
const message = (seq: number) => ({
  id: MessageId.make(`00000000-0000-4000-8000-${String(seq).padStart(12, "0")}`),
  seq,
  from: them,
  text: `Message ${seq}`,
  photo: null,
  clip: null,
  sentAt: seq,
})
const opened = (...seqs: Array<number>) =>
  ({
    _tag: "Opened",
    me,
    peer,
    status: { endsAt: 1000, keptBy: [], paused: false, waitsFor: null, date: null },
    messages: seqs.map(message),
    hasOlder: false,
    outcome: null,
  }) as const
const open = receive(emptyThread, opened(1, 2), 0)
const all: Remembered = remember(new Map(), id, open)
const listed: ListedChat = {
  chat: { id, peer, photo: null, about: null, endsAt: 1000 },
  news: undefined,
  endsAt: 1000,
}
const news = {
  id,
  endsAt: 1000,
  unread: 0,
  isNew: false,
  yourTurn: false,
  saidGoodbye: false,
  date: null,
  changedAt: 0,
}
const inboxWith = (over: Partial<typeof news>): Inbox => ({
  ...emptyInbox,
  news: new Map([[id, { ...news, ...over }]]),
})

it("opens a chat with the messages it had, and waits for the connection", () => {
  const start = startOf(all, id, emptyInbox, 0)
  expect(start.messages).toHaveLength(2)
  expect(start.phase).toBe("connecting")
  // Closing the screen before it was connected changes nothing.
  expect(remember(all, id, disconnected(open))).toBe(all)
})

it("forgets a chat that is over", () => {
  const ends: ReadonlyArray<Thread> = [
    receive(open, { _tag: "Ended" }, 0),
    receive(open, { _tag: "SaidGoodbye", peer, line: "noSpark" as never }, 0),
    leave(open, "noSpark" as never),
  ]
  for (const thread of ends) expect(remember(all, id, thread).size).toBe(0)
})

it("shows nothing of a chat that ended while nobody looked", () => {
  expect(startOf(all, id, emptyInbox, 1000)).toBe(emptyThread)
  expect(startOf(all, id, inboxWith({ saidGoodbye: true }), 0)).toBe(emptyThread)
  expect(startOf(all, id, { ...emptyInbox, gone: new Set([id]) }, 0)).toBe(emptyThread)
  // It went on longer than the phone knew.
  expect(startOf(all, id, inboxWith({ endsAt: 5000 }), 1000).messages).toHaveLength(2)

  expect(keepOpen(all, [listed], emptyInbox)).toBe(all)
  expect(keepOpen(all, [], emptyInbox).size).toBe(0)
  expect(keepOpen(all, [listed], inboxWith({ saidGoodbye: true })).size).toBe(0)
})

it("drops messages that the server doesn't have any more", () => {
  const start = startOf(all, id, emptyInbox, 0)
  const withOlder = receive(start, { ...opened(2, 3), hasOlder: true }, 0)
  expect(withOlder.messages.map(({ seq }) => seq)).toEqual([1, 2, 3])
  expect(receive(start, opened(1, 3), 0).messages.map(({ seq }) => seq)).toEqual([1, 3])
  expect(receive(start, opened(), 0).messages).toEqual([])
})

it("remembers only the newest messages of a long chat", () => {
  const seqs = Array.from({ length: 120 }, (_, at) => at + 1)
  const long = remember(new Map(), id, receive(emptyThread, opened(...seqs), 0)).get(id)
  expect(long?.messages.map(({ seq }) => seq)).toEqual(seqs.slice(-MESSAGES_AT_ONCE))
  expect(long?.older).toBe("more")
})
