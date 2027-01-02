import { type ChatDate, DATE_DAYS, openTimes } from "@tact/api"
import type { Texts } from "../texts/languages.ts"

export type DayPart = keyof Texts["dates"]["parts"]

/** Every half hour for each part of the day, so that nobody has to turn a wheel. */
export const TIMES = {
  morning: ["8:00", "8:30", "9:00", "9:30", "10:00", "10:30", "11:00", "11:30"],
  noon: ["12:00", "12:30", "13:00", "13:30", "14:00", "14:30", "15:00", "15:30"],
  evening: ["17:00", "17:30", "18:00", "18:30", "19:00", "19:30", "20:00", "20:30"],
  night: ["21:00", "21:30", "22:00", "22:30", "23:00", "23:30"],
} as const satisfies Record<DayPart, ReadonlyArray<string>>

export const DAY_PARTS = Object.keys(TIMES) as ReadonlyArray<DayPart>

/** The days that can be picked, each at midnight on this phone. The first is today. */
export const nextDays = (now: number): ReadonlyArray<Date> => {
  const today = new Date(now)
  return Array.from(
    { length: DATE_DAYS },
    (_, more) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + more),
  )
}

export const startOf = (day: Date, time: string): number => {
  const [hours, minutes] = time.split(":").map(Number)
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), hours, minutes).getTime()
}

export const timeText = (at: number) => {
  const date = new Date(at)
  return `${date.getHours()}:${String(date.getMinutes()).padStart(2, "0")}`
}

export const partOf = (at: number): DayPart => {
  const hour = new Date(at).getHours()
  if (hour < 12) return "morning"
  if (hour < 17) return "noon"
  return hour < 21 ? "evening" : "night"
}

const weekday = (names: ReadonlyArray<string>, at: number) => names[new Date(at).getDay()] ?? ""

/** Like "Saturday". */
export const weekdayOf = (at: number, { dates }: Texts) => weekday(dates.weekdays, at)

export const shortDay = (at: number, { dates }: Texts) =>
  dates.day(weekday(dates.shortWeekdays, at), new Date(at).getDate())

/** Like "Sat 26, 11:00". */
export const shortWhen = (at: number, texts: Texts) =>
  texts.dates.at(shortDay(at, texts), timeText(at))

const WEEK = 6 * 24 * 3_600_000

/** Like "Saturday, 11:00". With the day of the month when the weekday alone could be another one. */
export const longWhen = (at: number, now: number, texts: Texts) => {
  const { dates } = texts
  const name = weekday(dates.weekdays, at)
  const day = Math.abs(at - now) < WEEK ? name : dates.day(name, new Date(at).getDate())
  return dates.at(day, timeText(at))
}

/** Like "On Saturday", for something in the past. */
export const onDay = (at: number, now: number, { dates }: Texts) => {
  const on = weekday(dates.onWeekdays, at)
  return now - at < WEEK ? on : dates.day(on, new Date(at).getDate())
}

/** Like "Saturday morning, 11:00", for a date that both agreed on. */
export const agreedWhen = (at: number, now: number, texts: Texts) => {
  if (Math.abs(at - now) >= WEEK) return longWhen(at, now, texts)
  const { dates } = texts
  const day = dates.dayPart(weekday(dates.weekdays, at), dates.inParts[partOf(at)])
  return dates.at(day, timeText(at))
}

/** The question at the top of its screen. Before a morning, it already comes the evening before. */
export const stillOnTitle = (at: number, now: number, { dates }: Texts) =>
  new Date(at).toDateString() === new Date(now).toDateString()
    ? dates.stillOnFor[partOf(at)]
    : dates.stillOnTomorrow

/** Like "On Saturday morning we ask you both if it's still on." */
export const weAskText = (at: number, { dates }: Texts) =>
  dates.weAsk(weekday(dates.onWeekdays, at), dates.inParts[partOf(at)])

/** Like "Fri 19:00", for several next to each other. */
const briefWhen = (at: number, now: number, texts: Texts) => {
  const { dates } = texts
  const when =
    Math.abs(at - now) < WEEK
      ? `${weekday(dates.shortWeekdays, at)} ${timeText(at)}`
      : dates.shortAt(shortDay(at, texts), timeText(at))
  return when.replaceAll(" ", "\u00a0")
}

/** Like "Fri 19:00, Sat 18:00". */
export const briefList = (times: ReadonlyArray<number>, now: number, texts: Texts) =>
  times.map((at) => briefWhen(at, now, texts)).join(", ")

/** When a date is, or all the times that can still be picked. */
export const whenOf = (date: ChatDate, now: number, texts: Texts) => {
  const times = date.state === "asked" ? openTimes(date, now) : []
  return times.length > 1
    ? briefList(times, now, texts)
    : longWhen(times[0] ?? date.startsAt, now, texts)
}

/** The question at the top of the sheet, like "Saturday at 11:00, coffee?". */
export const askTitle = (
  times: ReadonlyArray<number>,
  now: number,
  idea: string | null,
  texts: Texts,
) => {
  const { dates } = texts
  const [at] = times
  if (at === undefined) return dates.whenFree
  if (times.length > 1) {
    const last = briefWhen(times.at(-1) ?? at, now, texts)
    const all = dates.or(briefList(times.slice(0, -1), now, texts), last)
    const start = all.charAt(0).toUpperCase() + all.slice(1)
    return idea === null ? dates.askTimes(start) : dates.askTimesFor(start, idea)
  }
  const on = weekday(dates.onWeekdays, at)
  const time = timeText(at)
  return idea === null ? dates.askTitle(on, time) : dates.askTitleFor(on, time, idea)
}
