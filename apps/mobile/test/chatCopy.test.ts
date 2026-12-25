import { ChatId, MessageId, UserId } from "@tact/api"
import { expect, it } from "vitest"
import {
  type Chats,
  chatsIn,
  copyOf,
  decodeCopy,
  encodeCopy,
  lastEnd,
} from "../src/chat/chatCopy.ts"
import { remember } from "../src/chat/remembered.ts"
import { emptyThread, receive, type Thread, write } from "../src/chat/thread.ts"
import { emptyInbox } from "../src/inbox/news.ts"

const uuid = (end: number) => `a0000000-0000-4000-8000-${String(end).padStart(12, "0")}`
const me = UserId.make(`eu_user_${uuid(1)}`)
const peer = { id: UserId.make(`eu_user_${uuid(2)}`), name: "Marek" }
const [first, second] = [ChatId.make(`eu_chat_${uuid(3)}`), ChatId.make(`eu_chat_${uuid(4)}`)]

const chat = (id: ChatId, endsAt: number | null) => ({ id, peer, photo: null, about: null, endsAt })
const news = (id: ChatId, endsAt: number | null) => ({
  id,
  endsAt,
  unread: 1,
  isNew: false,
  yourTurn: true,
  silence: null,
  saidGoodbye: false,
  date: null,
  changedAt: 5,
})
const thread = (endsAt: number | null): Thread =>
  receive(
    emptyThread,
    {
      _tag: "Opened",
      me,
      peer,
      status: { endsAt, keptBy: [], paused: false, waitsFor: null, date: null },
      messages: [
        {
          id: MessageId.make(uuid(5)),
          seq: 1,
          from: peer.id,
          text: "Hi",
          photo: null,
          clip: null,
          sentAt: 1,
        },
      ],
      hasOlder: true,
      outcome: null,
    },
    0,
  )
const text = { id: MessageId.make(uuid(6)), text: "Still up?", file: null, trouble: null }
const all: Chats = {
  chats: [chat(first, 1000), chat(second, 2000)],
  inbox: { ...emptyInbox, news: new Map([[first, news(first, 1000)]]) },
  remembered: remember(remember(new Map(), first, write(thread(1000), text)), second, thread(2000)),
}
const reopened = (chats: Chats, closedAt: number, openedAt: number) => {
  const copy = decodeCopy(encodeCopy(copyOf(me, chats, closedAt)))
  if (copy === null) throw new Error("It can't be read")
  return chatsIn(copy, openedAt)
}

it("has the chats, their messages and the unsent texts after the app was closed", () => {
  const { chats, inbox, remembered } = reopened(all, 0, 500)
  expect(chats).toEqual(all.chats)
  expect(inbox).toEqual(all.inbox)
  expect(remembered).toEqual(all.remembered)
  expect(remembered.get(first)?.pending).toEqual([text])
})

it("has nothing of a chat whose time ran out meanwhile", () => {
  const { chats, inbox, remembered } = reopened(all, 0, 1000)
  expect(chats.map(({ id }) => id)).toEqual([second])
  expect(inbox.news.size).toBe(0)
  expect([...remembered.keys()]).toEqual([second])
  expect(encodeCopy(copyOf(me, all, 1000))).not.toContain(first)
  expect(lastEnd(all, 999)).toBe(0)
  expect(lastEnd(all, 1500)).toBe(1000)
})

it("knows from the inbox that a chat goes on or is over", () => {
  const withNews = (over: object) => ({
    ...all,
    inbox: { ...emptyInbox, news: new Map([[first, { ...news(first, null), ...over }]]) },
  })
  expect(reopened(withNews({}), 0, 1000).chats.map(({ id }) => id)).toEqual([first, second])
  expect(reopened(withNews({}), 0, 1000).remembered.has(first)).toBe(true)
  const gone = { ...all, inbox: { ...emptyInbox, gone: new Set([first]) } }
  for (const over of [withNews({ saidGoodbye: true }), gone]) {
    expect(encodeCopy(copyOf(me, over, 0))).not.toContain(first)
  }
})

it("reads nothing that another version of the app wrote", () => {
  expect(decodeCopy("{}")).toBeNull()
  expect(decodeCopy("not even JSON")).toBeNull()
})
