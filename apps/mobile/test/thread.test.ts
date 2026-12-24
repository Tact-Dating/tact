import { type ChatEvent, MessageId, UserId } from "@tact/api"
import { describe, expect, it } from "vitest"
import {
  disconnected,
  emptyThread,
  isLastCall,
  keeping,
  LAST_CALL,
  leave,
  receive as receiveAt,
  type Thread,
  write,
} from "../src/chat/thread.ts"
import { limitNote, timeLeft } from "../src/chat/timeLeft.ts"
import { en } from "../src/texts/en.ts"

const me = UserId.make("eu_a0000000-0000-4000-8000-000000000001")
const them = UserId.make("eu_a0000000-0000-4000-8000-000000000002")
const receive = (thread: Thread, event: ChatEvent) => receiveAt(thread, event, 0)
const uuid = (n: number) => MessageId.make(`00000000-0000-4000-8000-00000000000${n}`)
const message = (seq: number, from = them) => ({
  id: uuid(seq),
  seq,
  from,
  text: `Message ${seq}`,
  photo: null,
  clip: null,
  sentAt: seq,
})
const status = { endsAt: 1000, keptBy: [], paused: false, waitsFor: null, date: null }
const opened = (...messages: Array<ReturnType<typeof message>>) =>
  ({
    _tag: "Opened",
    me,
    peer: { id: them, name: "Marek" },
    status,
    messages,
    outcome: null,
  }) as const

describe("a chat on the phone", () => {
  it("keeps messages in order and shows each once", () => {
    let thread = receive(emptyThread, opened(message(1)))
    thread = receive(thread, { _tag: "MessageAdded", message: message(3) })
    thread = receive(thread, { _tag: "MessageAdded", message: message(2) })
    thread = receive(thread, { _tag: "MessageAdded", message: message(3) })
    expect(thread.messages.map((each) => each.seq)).toEqual([1, 2, 3])
  })

  it("holds an own message as pending until the server confirms it", () => {
    let thread = write(receive(emptyThread, opened()), {
      id: uuid(1),
      text: "Hi",
      file: null,
      trouble: null,
    })
    thread = receive(disconnected(thread), opened())
    expect(thread.pending).toHaveLength(1)
    thread = receive(thread, opened(message(1, me)))
    expect(thread.pending).toHaveLength(0)
    expect(thread.messages).toHaveLength(1)
  })

  it("forgets everything when the chat ends, and stays ended", () => {
    const ended = receive(receive(emptyThread, opened(message(1))), { _tag: "Ended" })
    expect(ended.messages).toEqual([])
    expect(disconnected(ended).phase).toBe("ended")
    expect(write(ended, { id: uuid(2), text: "Hi", file: null, trouble: null }).pending).toEqual([])
  })

  it("asks for an answer near the end, but only the one who owes it", () => {
    const soon = 1000 - LAST_CALL
    const theirs = receive(emptyThread, opened(message(1)))
    expect(isLastCall(theirs, soon - 1)).toBe(false)
    expect(isLastCall(theirs, soon)).toBe(true)
    expect(
      isLastCall(write(theirs, { id: uuid(2), text: "Hi", file: null, trouble: null }), soon),
    ).toBe(false)
    expect(isLastCall(leave(theirs, "noMatch"), soon)).toBe(false)
    expect(isLastCall(receive(emptyThread, opened(message(1, me))), soon)).toBe(false)
    expect(isLastCall(receive(emptyThread, opened()), soon)).toBe(false)
  })

  it("knows who asked to keep the chat", () => {
    expect(keeping({ me, status })).toBe("nobody")
    expect(keeping({ me, status: { ...status, keptBy: [me] } })).toBe("me")
    expect(keeping({ me, status: { ...status, keptBy: [them] } })).toBe("them")
    expect(keeping({ me, status: { ...status, endsAt: null, keptBy: [me, them] } })).toBe("both")
  })
})

it("says how long a chat has left", () => {
  const hour = 3_600_000
  expect(timeLeft(24 * hour, 0, en)).toBe("Disappears in 24 h")
  expect(timeLeft(hour + 1, 0, en)).toBe("Disappears in 2 h")
  expect(timeLeft(hour, 0, en)).toBe("Disappears in 1 h")
  expect(timeLeft(hour - 60_000, 0, en)).toBe("Disappears in 59 min")
  expect(timeLeft(1, 0, en)).toBe("Disappears in 1 min")
  expect(timeLeft(0, 0, en)).toBe("Disappearing now")
  expect(timeLeft(null, 0, en)).toBe("No time limit")
})

it("says when more messages can be sent", () => {
  expect(limitNote(40_000, 0, en)).toBe("Too many messages. You can send more in 1 min.")
  expect(limitNote(5 * 3_600_000, 0, en)).toBe("Too many messages. You can send more in 5 h.")
  expect(limitNote(0, 3000, en)).toBe("Too many messages. You can send more in 1 min.")
})
