import { type ChatEvent, MessageId, UserId } from "@tact/api"
import { describe, expect, it } from "vitest"
import { deeperQuestion } from "../src/chat/deeper.ts"
import {
  disconnected,
  emptyThread,
  isLastCall,
  isWaiting,
  keeping,
  LAST_CALL,
  leave,
  markOf,
  receive as receiveAt,
  silenceSoFar,
  type Thread,
  wantOlder,
  write,
} from "../src/chat/thread.ts"
import { lastCallText, limitNote, openUntil } from "../src/chat/timeLeft.ts"
import { type InCommon, inCommonText, nothing } from "../src/profile/shared.ts"
import { en } from "../src/texts/en.ts"
import { textsOf } from "../src/texts/languages.ts"

const me = UserId.make("eu_user_a0000000-0000-4000-8000-000000000001")
const them = UserId.make("eu_user_a0000000-0000-4000-8000-000000000002")
const receive = (thread: Thread, event: ChatEvent) => receiveAt(thread, event, 0)
const uuid = (n: number) => MessageId.make(`00000000-0000-4000-8000-${String(n).padStart(12, "0")}`)
const message = (seq: number, from = them) => ({
  id: uuid(seq),
  seq,
  from,
  text: `Message ${seq}`,
  photo: null,
  clip: null,
  sentAt: seq,
})
const status = {
  endsAt: 1000,
  keptBy: [],
  paused: false,
  datesGoOn: false,
  noDates: [],
  waitsFor: null,
  date: null,
}
const opened = (...messages: Array<ReturnType<typeof message>>) =>
  ({
    _tag: "Opened",
    me,
    peer: { id: them, name: "Marek" },
    status,
    messages,
    hasOlder: false,
    outcome: null,
    receipts: { arrived: 0, read: 0 },
  }) as const

describe("a chat on the phone", () => {
  it("knows how far each own message got", () => {
    const receipts = { arrived: 2, read: 1 }
    const thread = receive(receive(emptyThread, opened(message(1, me))), {
      _tag: "ReceiptsChanged",
      receipts,
    })
    const marks = [1, 2, 3].map((seq) => markOf(message(seq, me), thread.receipts))
    expect(marks).toEqual(["read", "arrived", "sent"])
    const photo = { state: "checking", path: "/photo", width: 1, height: 1, blur: null } as const
    expect(markOf({ ...message(1, me), photo }, receipts)).toBeNull()
    expect(markOf({ ...message(1, me), photo: { ...photo, state: "shown" } }, receipts)).toBe(
      "read",
    )
  })

  it("keeps messages in order and shows each once", () => {
    let thread = receive(emptyThread, opened(message(1)))
    thread = receive(thread, { _tag: "MessageAdded", message: message(3) })
    thread = receive(thread, { _tag: "MessageAdded", message: message(2) })
    thread = receive(thread, { _tag: "MessageAdded", message: message(3) })
    expect(thread.messages.map((each) => each.seq)).toEqual([1, 2, 3])
  })

  it("puts older messages before the others, and leaves no hole", () => {
    const hasOlder = true
    let thread = receive(emptyThread, { ...opened(message(5), message(6)), hasOlder })
    expect(thread.older).toBe("more")
    // One that changed, but is not loaded yet.
    expect(receive(thread, { _tag: "MessageAdded", message: message(2) })).toBe(thread)
    thread = wantOlder(thread)
    const older = { _tag: "OlderMessages", before: 5, hasOlder: false } as const
    thread = receive(thread, { ...older, messages: [message(3), message(4)] })
    expect(thread.messages.map(({ seq }) => seq)).toEqual([3, 4, 5, 6])
    expect(thread.older).toBe("none")
    // The answer to a question from before a reconnect.
    expect(receive(thread, { ...older, messages: [message(4)] })).toBe(thread)

    const back = receive(thread, { ...opened(message(6), message(7)), hasOlder })
    expect(back.messages.map(({ seq }) => seq)).toEqual([3, 4, 5, 6, 7])
    expect(back.older).toBe("none")
    const muchLater = receive(thread, { ...opened(message(60), message(61)), hasOlder })
    expect(muchLater.messages.map(({ seq }) => seq)).toEqual([60, 61])
    expect(muchLater.older).toBe("more")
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

  it("knows who waits for an answer", () => {
    expect(isWaiting(receive(emptyThread, opened()))).toBe(false)
    const theirs = receive(emptyThread, opened(message(1, me), message(2)))
    expect(isWaiting(theirs)).toBe(false)
    const mine = write(theirs, { id: uuid(3), text: "Hi", file: null, trouble: null })
    expect(isWaiting(mine)).toBe(true)
    expect(isWaiting(leave(mine, "noMatch"))).toBe(false)
    expect(isWaiting(receive(emptyThread, opened(message(1, me))))).toBe(true)
  })

  it("knows who asked to keep the chat", () => {
    expect(keeping({ me, status })).toBe("nobody")
    expect(keeping({ me, status: { ...status, keptBy: [me] } })).toBe("me")
    expect(keeping({ me, status: { ...status, keptBy: [them] } })).toBe("them")
    expect(keeping({ me, status: { ...status, endsAt: null, keptBy: [me, them] } })).toBe("both")
  })
})

describe("the deeper question", () => {
  const talk = (...from: Array<UserId>) =>
    receive(emptyThread, opened(...from.map((each, at) => message(at + 1, each))))

  it("comes once both have written, and before the hint about a date", () => {
    expect(deeperQuestion(talk(them, me), en)).toBeNull()
    expect(deeperQuestion(talk(them, them, them), en)).toBeNull()
    expect(en.deeper.questions).toContain(deeperQuestion(talk(them, me, them), en))
    expect(deeperQuestion(talk(them, me, them, me, them, me, them, me, them, me), en)).toBeNull()
  })

  it("stays while the connection is lost, and goes when one of them has asked it", () => {
    const thread = talk(them, me, them)
    const question = deeperQuestion(thread, en)
    expect(deeperQuestion(disconnected(thread), en)).toBe(question)
    // The other person's app can speak another language.
    const [text = ""] = textsOf.pl.deeper.questions
    const asked = { ...message(4), text }
    expect(deeperQuestion(receive(thread, opened(message(1, me), asked)), en)).toBeNull()
  })
})

it("says what two people have in common", () => {
  const own = { hereFor: "longTerm", tastes: ["humor", "music"] } as const
  const text = (theirs: InCommon) => inCommonText(own, theirs, en)
  expect(text({ hereFor: "longTerm", tastes: ["dancing", "music"] })).toBe(
    "You both hope for long term, and you both like good music.",
  )
  expect(text({ hereFor: "longTerm", tastes: [] })).toBe("You both hope for long term")
  expect(text({ hereFor: "date", tastes: ["humor"] })).toBe("You both like humor")
  expect(text(nothing)).toBeNull()
  expect(inCommonText(nothing, nothing, en)).toBeNull()
})

it("says until when a chat is open", () => {
  const now = new Date(2026, 11, 24, 19, 40).getTime()
  const at = (day: number, hour: number, minute: number) =>
    openUntil(new Date(2026, 11, day, hour, minute).getTime(), now, en)
  expect(at(25, 19, 40)).toBe("Open until tomorrow, 19:40")
  expect(at(24, 22, 5)).toBe("Open until today, 22:05")
  expect(at(25, 0, 0)).toBe("Open until tomorrow, 0:00")
  expect(at(26, 0, 0)).toBe("Open until Sat 26, 0:00")
  expect(openUntil(now, now, en)).toBe("Disappearing now")
  expect(openUntil(null, now, en)).toBe("No end time")
})

it("says how long someone can still answer", () => {
  const hour = 3_600_000
  expect(lastCallText(2 * hour + 1, en)).toBe("This chat is open for 3 more hours.")
  expect(lastCallText(hour, en)).toBe("This chat is open for 1 more hour.")
  expect(lastCallText(hour - 60_000, en)).toBe("This chat is open for 59 more minutes.")
  expect(lastCallText(-5, en)).toBe("This chat is open for 1 more minute.")
})

it("says when more messages can be sent", () => {
  expect(limitNote(40_000, 0, en)).toBe("Too many messages. You can send more in 1 min.")
  expect(limitNote(5 * 3_600_000, 0, en)).toBe("Too many messages. You can send more in 5 h.")
  expect(limitNote(0, 3000, en)).toBe("Too many messages. You can send more in 1 min.")
})

describe("who can write, from the first moment", () => {
  const news = { endsAt: 1000, saidGoodbye: false }
  const paused = { ...status, paused: true }

  it("is unknown until something says it", () => {
    expect(silenceSoFar(emptyThread, undefined, undefined, 0)).toBe("unknown")
    // Stored by the server before it knew about this.
    expect(silenceSoFar(emptyThread, news, undefined, 0)).toBe("unknown")
  })

  it("comes from the inbox, or from the note that was just sent", () => {
    expect(silenceSoFar(emptyThread, undefined, "waiting", 0)).toBe("waiting")
    expect(silenceSoFar(emptyThread, { ...news, silence: null }, "waiting", 0)).toBeNull()
    expect(silenceSoFar(emptyThread, { ...news, silence: "paused" }, null, 0)).toBe("paused")
  })

  it("is decided by the chat as soon as it is open", () => {
    const thread = receive(emptyThread, { ...opened(), status: paused })
    expect(silenceSoFar(thread, { ...news, silence: null }, null, 0)).toBe("paused")
    // Without a connection the inbox knows more.
    const lost = disconnected(thread)
    expect(silenceSoFar(lost, { ...news, silence: null }, null, 0)).toBeNull()
    expect(silenceSoFar(lost, undefined, null, 0)).toBe("paused")
  })

  it("lets nobody begin in a chat that is over", () => {
    const over = { ...news, silence: null }
    expect(silenceSoFar(emptyThread, { ...over, saidGoodbye: true }, null, 0)).toBe("unknown")
    expect(silenceSoFar(emptyThread, over, null, 1000)).toBe("unknown")
  })
})
