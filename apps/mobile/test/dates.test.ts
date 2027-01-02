import { type ChatDate, DATE_DAYS, DateId, MessageId, UserId } from "@tact/api"
import { describe, expect, it } from "vitest"
import { withSaid } from "../src/chat/said.ts"
import { emptyThread, receive, type Thread } from "../src/chat/thread.ts"
import { cancelsNow } from "../src/dates/cancels.ts"
import {
  askTitle,
  DAY_PARTS,
  longWhen,
  nextDays,
  partOf,
  startOf,
  stillOnTitle,
  TIMES,
  whenOf,
} from "../src/dates/days.ts"
import { isLoadedAt, isOpen, isShown, placeOf, waitsFor } from "../src/dates/place.ts"
import { wantsNudge } from "../src/dates/wantsNudge.ts"
import { en } from "../src/texts/en.ts"

const me = UserId.make("eu_user_a0000000-0000-4000-8000-000000000001")
const them = UserId.make("eu_user_a0000000-0000-4000-8000-000000000002")
const idOf = (n: number) => DateId.make(`00000000-0000-4000-8000-00000000000${n}`)

const date = (more: Partial<ChatDate> = {}): ChatDate => ({
  id: idOf(1),
  startsAt: 1000,
  idea: "coffee",
  place: "",
  askedBy: them,
  state: "asked",
  endedBy: null,
  after: 2,
  stillOnFrom: null,
  spot: null,
  coming: [],
  hereBy: [],
  waiting: null,
  howFrom: null,
  times: [],
  instead: false,
  bothLiked: false,
  ...more,
})

const message = (seq: number, from = them) => ({
  id: MessageId.make(`00000000-0000-4000-8000-0000000000${String(seq).padStart(2, "0")}`),
  seq,
  from,
  text: "Hi",
  photo: null,
  clip: null,
  sentAt: seq,
})

const chat = (its: ChatDate | null, messages: Thread["messages"] = []): Thread => ({
  ...emptyThread,
  phase: "open",
  me,
  status: {
    endsAt: 5000,
    keptBy: [],
    paused: false,
    datesGoOn: false,
    noDates: [],
    waitsFor: null,
    date: its,
  },
  messages,
})

describe("cancelling a date", () => {
  const hour = 3_600_000
  const its = date({ state: "agreed", startsAt: 48 * hour })

  it("counts within the last day, and warns before the third", () => {
    expect(cancelsNow(its, 2, 24 * hour)).toBe("fine")
    expect(cancelsNow(its, 1, 24 * hour + 1)).toBe("late")
    expect(cancelsNow(its, 2, 24 * hour + 1)).toBe("oneTooMany")
    expect(cancelsNow(its, 2, 48 * hour)).toBe("fine")
    expect(cancelsNow({ ...its, state: "asked" }, 2, 47 * hour)).toBe("fine")
    expect(cancelsNow(null, 2, 0)).toBe("fine")
  })
})

describe("picking a time", () => {
  it("offers whole days, also at the end of a year", () => {
    const days = nextDays(new Date(2026, 11, 24, 23, 50).getTime())
    expect(days).toHaveLength(DATE_DAYS)
    expect(days[0]).toEqual(new Date(2026, 11, 24))
    expect(days[8]).toEqual(new Date(2027, 0, 1))
  })

  it("keeps the hour on the day when clocks change", () => {
    const start = new Date(startOf(new Date(2027, 2, 28), "11:00"))
    expect([start.getDate(), start.getHours()]).toEqual([28, 11])
  })

  it("finds the part of the day that holds a time", () => {
    for (const part of DAY_PARTS) {
      for (const time of TIMES[part]) {
        expect(partOf(startOf(new Date(2026, 11, 26), time))).toBe(part)
      }
    }
  })

  it("adds the day of the month when the weekday is not enough", () => {
    const now = new Date(2026, 11, 24, 12).getTime()
    const at = (day: number) => longWhen(new Date(2026, 11, day, 11).getTime(), now, en)
    expect(at(26)).toBe("Saturday, 11:00")
    expect(at(31)).toContain("31")
  })
})

describe("several times", () => {
  const now = new Date(2026, 11, 24, 12).getTime()
  const at = (day: number, hour: number) => new Date(2026, 11, day, hour).getTime()
  const plain = (text: string) => text.replaceAll("\u00a0", " ")

  it("are in the title, and one alone reads as before", () => {
    const title = (...times: ReadonlyArray<number>) => plain(askTitle(times, now, "coffee", en))
    expect(title()).toBe("When are you free?")
    expect(title(at(26, 18))).toBe("Saturday at 18:00, coffee?")
    expect(title(at(25, 19), at(26, 18))).toBe("Fri 19:00 or Sat 18:00, coffee?")
    // A weekday alone could be the one of this week.
    expect(title(at(25, 19), at(26, 18), at(33, 9))).toBe(
      "Fri 19:00, Sat 18:00 or Sat 2 at 9:00, coffee?",
    )
  })

  it("leave the card one by one as they pass, and stand alone once one is agreed on", () => {
    const times = [at(25, 19), at(26, 18)]
    const asked = date({ startsAt: at(26, 18), times })
    expect(plain(whenOf(asked, now, en))).toBe("Fri 19:00, Sat 18:00")
    expect(whenOf(asked, at(25, 20), en)).toBe("Saturday, 18:00")
    const picked = { _tag: "AnswerDate", id: asked.id, yes: true, startsAt: at(25, 19) } as const
    const said = [{ command: picked, late: true, sent: false }]
    const agreed = withSaid({ ...chat(asked), said }).status?.date
    expect(agreed).toMatchObject({ state: "agreed", startsAt: at(25, 19) })
    expect(agreed && whenOf(agreed, now, en)).toBe("Friday, 19:00")
  })
})

describe("a date in the chat", () => {
  it("stays between the messages where it came", () => {
    const messages = [message(1), message(2), message(3)]
    expect(placeOf(date(), messages)).toBe(2)
    expect(placeOf(date({ state: "agreed", after: 3 }), messages)).toBe(3)
  })

  it("can be found until it begins, and longer if there is a place to arrive at", () => {
    const minute = 60_000
    const startsAt = 600 * minute
    const agreed = date({ state: "agreed", startsAt })
    const there = { ...agreed, spot: { latitude: 52.2, longitude: 21 } }
    const at = (its: ChatDate) =>
      [-31, 0, 89, 90].map((minutes) => isOpen(its, startsAt + minutes * minute))
    expect(at(there)).toEqual([true, true, true, false])
    expect(at(agreed)).toEqual([true, false, false, false])
    expect(at(date({ startsAt }))).toEqual([true, false, false, false])
    expect(at({ ...there, state: "cancelled" })).toEqual([false, false, false, false])
  })

  it("says what it waits for", () => {
    const minute = 60_000
    const startsAt = 600 * minute
    const there = date({ state: "agreed", startsAt, spot: { latitude: 52.2, longitude: 21 } })
    expect(waitsFor(date(), me, 0)).toBe("answer")
    expect(waitsFor(date({ askedBy: me }), me, 0)).toBe(false)
    expect(waitsFor(there, me, startsAt - 121 * minute)).toBe(false)
    expect(waitsFor(there, me, startsAt)).toBe("here")
    expect(waitsFor({ ...there, hereBy: [me] }, me, startsAt)).toBe(false)
  })

  it("waits for the messages around it", () => {
    const agreed = date({ state: "agreed" })
    const messages = [{ seq: agreed.after + 5 }] as unknown as Thread["messages"]
    expect(isLoadedAt(agreed, { messages, older: "more" })).toBe(false)
    expect(isLoadedAt(agreed, { messages, older: "none" })).toBe(true)
  })

  it("goes away when nobody answered in time", () => {
    expect(isShown(date(), 999)).toBe(true)
    expect(isShown(date(), 1000)).toBe(false)
    expect(isShown(date({ state: "agreed" }), 1000)).toBe(true)
  })

  it("remembers how it went until there is another date", () => {
    const agreed = chat(date({ state: "agreed" }))
    const said = receive(agreed, { _tag: "OutcomeSaved", id: idOf(1), outcome: "liked" }, 0)
    expect(said.outcome).toBe("liked")
    const status = {
      endsAt: null,
      keptBy: [],
      paused: false,
      datesGoOn: false,
      noDates: [],
      waitsFor: null,
      date: date({ bothLiked: true }),
    }
    expect(receive(said, { _tag: "StatusChanged", status }, 0).outcome).toBe("liked")
    const next = { ...status, date: date({ id: idOf(2) }) }
    expect(receive(said, { _tag: "StatusChanged", status: next }, 0).outcome).toBeNull()
    expect(
      receive(agreed, { _tag: "OutcomeSaved", id: idOf(2), outcome: "liked" }, 0).outcome,
    ).toBeNull()
  })

  it("asks about tomorrow on the evening before", () => {
    const [today, tomorrow] = nextDays(Date.now())
    if (!today || !tomorrow) throw new Error("No days")
    const morning = startOf(tomorrow, "11:00")
    expect(stillOnTitle(morning, startOf(today, "20:00"), en)).toBe("Still on for tomorrow?")
    expect(stillOnTitle(morning, startOf(tomorrow, "7:00"), en)).toBe(en.dates.stillOnFor.morning)
  })

  it("is suggested once both have written enough", () => {
    const talk = (mine: number, theirs: number) =>
      Array.from({ length: mine + theirs }, (_, n) => message(n + 1, n < mine ? me : them))
    expect(wantsNudge(chat(null, talk(5, 5)))).toBe(true)
    expect(wantsNudge(chat(null, talk(4, 5)))).toBe(false)
    expect(wantsNudge(chat(null, talk(2, 12)))).toBe(false)
    expect(wantsNudge(chat(date(), talk(5, 5)))).toBe(false)
  })
})
