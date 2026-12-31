import { MessageId } from "@tact/api"
import { describe, expect, it } from "vitest"
import { newDays, sentDay } from "../src/chat/sentDay.ts"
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

describe("where a day starts in a chat", () => {
  const daysOf = (
    sentAt: ReadonlyArray<number>,
    { older = "none" as "none" | "more", pending = 0 } = {},
  ) => {
    const messages = sentAt.map((at, seq) => ({ id: idOf(seq), sentAt: at }))
    const waiting = Array.from({ length: pending }, (_, n) => ({ id: idOf(sentAt.length + n) }))
    const thread = { messages, pending: waiting, older } as unknown as Parameters<typeof newDays>[0]
    return [...newDays(thread, NOW).keys()].map((id) => Number(id.at(-1)))
  }

  it("is said for each day, and not when all of it is from today", () => {
    expect(daysOf([on(31, 7), on(31, 8)])).toEqual([])
    expect(daysOf([on(29), on(29, 23), on(30, 0), on(31, 8)])).toEqual([0, 2, 3])
  })

  it("isn't known for the oldest message while there are older ones", () => {
    expect(daysOf([on(29), on(30)], { older: "more" })).toEqual([1])
  })

  it("is there for a message that is still on its way, but not twice", () => {
    expect(daysOf([on(30)], { pending: 2 })).toEqual([0, 1])
  })

  it("isn't said again when a clock went back a little", () => {
    expect(daysOf([on(30), on(31, 0), on(30, 23), on(31, 1)])).toEqual([0, 1])
  })
})
