import { ChatId, MESSAGES_AT_ONCE, MessageId, UserId } from "@tact/api"
import { expect, it } from "vitest"
import {
  keepOpen,
  missedChats,
  type Remembered,
  remember,
  startOf,
  unsent,
  withoutMissed,
} from "../src/chat/remembered.ts"
import {
  disconnected,
  emptyThread,
  leave,
  receive,
  type Thread,
  write,
} from "../src/chat/thread.ts"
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
    status: {
      endsAt: 1000,
      keptBy: [],
      paused: false,
      datesGoOn: false,
      noDates: [],
      waitsFor: null,
      date: null,
    },
    messages: seqs.map(message),
    hasOlder: false,
    outcome: null,
    receipts: { arrived: 0, read: 0 },
  }) as const
const open = receive(emptyThread, opened(1, 2), 0)
const all: Remembered = remember(new Map(), id, open, 0)
const listed: ListedChat = {
  chat: { id, peer, photo: null, about: null, endsAt: 1000 },
  news: undefined,
  endsAt: 1000,
}
const news = {
  id,
  endsAt: 1000,
  unread: 0,
  newest: 0,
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
  expect(remember(all, id, disconnected(open), 0)).toBe(all)
})

it("forgets a chat that is over", () => {
  const ends: ReadonlyArray<Thread> = [
    receive(open, { _tag: "Ended" }, 0),
    receive(open, { _tag: "SaidGoodbye", peer, line: "noSpark" as never, date: null }, 0),
    leave(open, "noSpark" as never),
  ]
  for (const thread of ends) expect(remember(all, id, thread, 0).size).toBe(0)
})

it("shows nothing of a chat that ended while nobody looked", () => {
  expect(startOf(all, id, emptyInbox, 1000)).toBe(emptyThread)
  expect(startOf(all, id, inboxWith({ saidGoodbye: true }), 0)).toBe(emptyThread)
  expect(startOf(all, id, { ...emptyInbox, gone: new Set([id]) }, 0)).toBe(emptyThread)
  // It went on longer than the phone knew.
  expect(startOf(all, id, inboxWith({ endsAt: 5000 }), 1000).messages).toHaveLength(2)

  expect(keepOpen(all, [listed], emptyInbox, 0)).toBe(all)
  expect(keepOpen(all, [], emptyInbox, 0).size).toBe(0)
  expect(keepOpen(all, [listed], inboxWith({ saidGoodbye: true }), 0).size).toBe(0)
})

it("drops messages that the server doesn't have any more", () => {
  const start = startOf(all, id, emptyInbox, 0)
  // A moderator can have refused an older photo since then, so the server is asked again.
  const longer = receive(start, { ...opened(2, 3), hasOlder: true }, 0)
  expect(longer.messages.map(({ seq }) => seq)).toEqual([2, 3])
  expect(longer.older).toBe("more")
  // Nothing was missed when only the connection was lost for a moment.
  const back = receive(disconnected(open), { ...opened(2, 3), hasOlder: true }, 0)
  expect(back.messages.map(({ seq }) => seq)).toEqual([1, 2, 3])
  expect(receive(start, opened(1, 3), 0).messages.map(({ seq }) => seq)).toEqual([1, 3])
  expect(receive(start, opened(), 0).messages).toEqual([])
})

it("remembers only the newest messages of a long chat", () => {
  const seqs = Array.from({ length: 120 }, (_, at) => at + 1)
  const long = remember(new Map(), id, receive(emptyThread, opened(...seqs), 0), 0).get(id)
  expect(long?.messages.map(({ seq }) => seq)).toEqual(seqs.slice(-MESSAGES_AT_ONCE))
  expect(long?.older).toBe("more")
})

it("remembers what was written and is not sent yet, with and without a connection", () => {
  const text = { id: message(9).id, text: "Are you still up?", file: null, trouble: null }
  const photo = { kind: "photo", uri: "file:///1.jpg", width: 1, height: 1 } as const
  const lost = write(disconnected(open), text)
  const kept = remember(all, id, write(lost, { ...text, id: message(10).id, file: photo }), 0)
  expect(startOf(kept, id, emptyInbox, 0).pending).toEqual([
    text,
    { ...text, id: message(10).id, file: photo },
  ])
  expect(startOf(kept, id, emptyInbox, 0).messages).toHaveLength(2)
  expect(unsent(kept)).toEqual([id])
  expect(remember(new Map(), id, write(emptyThread, text), 0).get(id)?.pending).toEqual([text])

  const sent = receive(lost, { _tag: "MessageAdded", message: { ...message(9), from: me } }, 0)
  expect(unsent(remember(kept, id, { ...sent, phase: "open" }, 0))).toEqual([])
})

it("keeps a chat that only the inbox knows so far", () => {
  expect(keepOpen(all, [], inboxWith({}), 0)).toBe(all)
})

it("says for a day that a message didn't arrive before the chat ended", () => {
  const text = { id: message(9).id, text: "Are you still up?", file: null, trouble: null }
  const kept = remember(all, id, write(disconnected(open), text), 0)
  expect(missedChats(kept, emptyInbox, 999)).toEqual([])
  // Until the server says so, the message can still go out: the chat may have more time by now.
  expect(missedChats(kept, emptyInbox, 1000)).toEqual([{ id, name: "Marek" }])
  expect(unsent(kept)).toEqual([id])
  expect(startOf(kept, id, emptyInbox, 1000).messages).toEqual([])

  const over = remember(kept, id, receive(disconnected(open), { _tag: "Ended" }, 1000), 1000)
  expect(unsent(over)).toEqual([])
  expect(JSON.stringify([...over])).not.toContain("still up")
  expect(missedChats(over, emptyInbox, 1000)).toEqual([{ id, name: "Marek" }])
  expect(keepOpen(over, [], emptyInbox, 2000).has(id)).toBe(true)
  expect(keepOpen(over, [], emptyInbox, 25 * 3_600_000).has(id)).toBe(false)
  expect(withoutMissed(over, id).size).toBe(0)

  // They left it themselves, or the other one did, and that is another story.
  expect(missedChats(kept, { ...emptyInbox, left: new Set([id]) }, 1000)).toEqual([])
  expect(keepOpen(kept, [], inboxWith({ saidGoodbye: true }), 1000).size).toBe(0)
})
