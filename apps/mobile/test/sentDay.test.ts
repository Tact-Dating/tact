import { MessageId } from "@tact/api"
import { describe, expect, it } from "vitest"
import { breaksIn, breakText, sentDay } from "../src/chat/sentDay.ts"
import { en } from "../src/texts/en.ts"

const on = (day: number, hour = 12) => new Date(2026, 11, day, hour).getTime()
// A Thursday.
const NOW = on(31, 9)
const idOf = (n: number) => MessageId.make(`00000000-0000-4000-8000-00000000000${n}`)

describe("the name of a day in a chat", () => {
  it("is a weekday only while that can't be another one", () => {
    const names = [on(31, 0), on(30, 23), on(30, 0), on(29), on(25, 0), on(24)]
    expect(names.map((at) => sentDay(at, NOW, en))).toEqual([
      "Today",
      "Yesterday",
      "Yesterday",
      "Tuesday",
      "Friday",
      "24 December 2026",
    ])
  })
})

describe("the times between messages", () => {
  const breaksAt = (
    sentAt: ReadonlyArray<number>,
    { older = "none" as "none" | "more", pending = 0 } = {},
  ) => {
    const messages = sentAt.map((at, seq) => ({ id: idOf(seq), sentAt: at }))
    const waiting = Array.from({ length: pending }, (_, n) => ({ id: idOf(sentAt.length + n) }))
    const thread = { messages, pending: waiting, older } as unknown as Parameters<
      typeof breaksIn
    >[0]
    return [...breaksIn(thread, NOW)].map(([id, found]) => [
      Number(id.at(-1)),
      breakText(found, NOW, en),
    ])
  }

  it("name each new day, and say nothing when a chat began today", () => {
    expect(breaksAt([on(31, 7), on(31, 8)])).toEqual([])
    expect(breaksAt([on(29), on(30, 0), on(30, 1), on(31, 8)])).toEqual([
      [0, "Tuesday, 12:00"],
      [1, "Yesterday, 0:00"],
      [3, "Today, 8:00"],
    ])
  })

  it("come again after three hours without a message", () => {
    expect(breaksAt([on(31, 1), on(31, 3), on(31, 6)])).toEqual([[2, "6:00"]])
  })

  it("aren't known for the oldest message while there are older ones", () => {
    expect(breaksAt([on(29), on(30)], { older: "more" })).toEqual([[1, "Yesterday, 12:00"]])
  })

  it("are there for a message that is still on its way, but not twice", () => {
    expect(breaksAt([on(31, 5)], { pending: 2 })).toEqual([[1, "9:00"]])
  })

  it("don't come again when a clock went back a little", () => {
    const times = [on(30, 22), on(31, 0), on(30, 23), on(31, 1)]
    expect(breaksAt(times).map(([n]) => n)).toEqual([0, 1])
  })
})
