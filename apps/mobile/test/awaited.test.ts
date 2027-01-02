import { type ChatDate, DateId, UserId } from "@tact/api"
import { describe, expect, it } from "vitest"
import { emptyThread, type Thread } from "../src/chat/thread.ts"
import { awaited } from "../src/dates/awaited.ts"

const MINUTE = 60_000
const me = UserId.make("eu_user_a0000000-0000-4000-8000-000000000001")
const startsAt = 1_800_000_000_000
const date: ChatDate = {
  id: DateId.make("00000000-0000-4000-8000-000000000001"),
  startsAt,
  idea: "coffee",
  place: "Café by the old bridge",
  spot: { latitude: 52.2497, longitude: 21.0222 },
  askedBy: UserId.make("eu_user_a0000000-0000-4000-8000-000000000002"),
  state: "agreed",
  endedBy: null,
  after: 0,
  stillOnFrom: null,
  coming: [],
  hereBy: [],
  waiting: null,
  howFrom: null,
  times: [],
  instead: false,
  bothLiked: false,
}
const chat = (changes: Partial<ChatDate>, more: Partial<Thread> = {}): Thread => ({
  ...emptyThread,
  me,
  status: {
    endsAt: null,
    keptBy: [],
    paused: false,
    datesGoOn: false,
    noDates: [],
    waitsFor: null,
    date: { ...date, ...changes },
  },
  ...more,
})

describe("looking for the arrival by itself", () => {
  it("begins and ends with the time in which someone can say it", () => {
    const at = (minutes: number) => awaited(chat({}), startsAt + minutes * MINUTE) !== null
    expect([-121, -119, 0, 89, 91].map(at)).toEqual([false, true, true, true, false])
  })

  it("is only for a date that is on, with a point on the map", () => {
    expect(awaited(chat({ state: "asked" }), startsAt)).toBe(null)
    expect(awaited(chat({ state: "cancelled" }), startsAt)).toBe(null)
    expect(awaited(chat({ spot: null }), startsAt)).toBe(null)
    expect(awaited(emptyThread, startsAt)).toBe(null)
  })

  it("ends when they have arrived, also before the server knows", () => {
    expect(awaited(chat({ hereBy: [date.askedBy] }), startsAt)).not.toBe(null)
    expect(awaited(chat({ hereBy: [me] }), startsAt)).toBe(null)
    const said = { command: { _tag: "ImHere", id: date.id }, sent: false, late: true } as const
    expect(awaited(chat({}, { said: [said] }), startsAt)).toBe(null)
  })
})
