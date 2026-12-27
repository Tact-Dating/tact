import { type Language, UserId } from "@tact/api"
import { Schema } from "effect"
import { TIME_ZONE } from "../country.ts"

/** What a phone hears about an agreed date: that it is close, or that the other one is not coming. */
export const DateNews = Schema.Struct({
  kind: Schema.Literals(["reminder", "cancelled"]),
  startsAt: Schema.Int,
  /** Who the date is with. The line never names them. */
  other: UserId,
})
export type DateNews = typeof DateNews.Type

interface Words {
  readonly today: string
  readonly tomorrow: string
  /** For the day of a cancelled date that is further away. `day` is like "3 January". */
  readonly on: (day: string) => string
  readonly reminder: (day: string, time: string) => string
  readonly cancelled: (day: string, time: string) => string
  /** For the name of the month. */
  readonly locale: string
}

/** "at", which sounds different before eleven. */
const ukrainianAt = (time: string) => `${time.startsWith("11:") ? "об" : "о"} ${time}`

const words: Record<Language, Words> = {
  en: {
    locale: "en-GB",
    today: "today",
    tomorrow: "tomorrow",
    on: (day) => `on ${day}`,
    reminder: (day, time) => `You have a date ${day} at ${time}. Still on?`,
    cancelled: (day, time) => `Your date ${day} at ${time} is cancelled.`,
  },
  pl: {
    locale: "pl",
    today: "dzisiaj",
    tomorrow: "jutro",
    on: (day) => day,
    reminder: (day, time) => `Masz randkę ${day} o ${time}. Nadal aktualne?`,
    cancelled: (day, time) => `Randka ${day} o ${time} jest odwołana.`,
  },
  uk: {
    locale: "uk",
    today: "сьогодні",
    tomorrow: "завтра",
    on: (day) => day,
    reminder: (day, time) => `У тебе побачення ${day} ${ukrainianAt(time)}. Усе в силі?`,
    cancelled: (day, time) => `Побачення ${day} ${ukrainianAt(time)} скасовано.`,
  },
  ru: {
    locale: "ru",
    today: "сегодня",
    tomorrow: "завтра",
    on: (day) => day,
    reminder: (day, time) => `У тебя свидание ${day} в ${time}. Всё в силе?`,
    cancelled: (day, time) => `Свидание ${day} в ${time} отменено.`,
  },
  de: {
    locale: "de",
    today: "heute",
    tomorrow: "morgen",
    on: (day) => `am ${day}`,
    reminder: (day, time) => `Du hast ${day} um ${time} Uhr ein Date. Bleibt es dabei?`,
    cancelled: (day, time) => `Dein Date ${day} um ${time} Uhr ist abgesagt.`,
  },
  es: {
    locale: "es",
    today: "hoy",
    tomorrow: "mañana",
    on: (day) => `el ${day}`,
    reminder: (day, time) => `Tienes una cita ${day} a las ${time}. ¿Sigue en pie?`,
    cancelled: (day, time) => `Se ha cancelado tu cita: ${day} a las ${time}.`,
  },
}

/** Days since 1970 and minutes since midnight, on the clocks of the country. */
const localTime = (at: number) => {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: TIME_ZONE,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
  }).formatToParts(at)
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value)
  const day = Date.UTC(get("year"), get("month") - 1, get("day")) / 86_400_000
  return { day, minutes: get("hour") * 60 + get("minute") }
}

/** The line on the phone. Others may see it, so it has no name and no place. */
export const dateLine = (language: Language, { kind, startsAt }: DateNews, now: number) => {
  const texts = words[language]
  const { day, minutes } = localTime(startsAt)
  const time = `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`
  const daysAhead = day - localTime(now).day
  const inWords = () =>
    new Intl.DateTimeFormat(texts.locale, {
      timeZone: TIME_ZONE,
      day: "numeric",
      month: "long",
    }).format(startsAt)
  const when =
    daysAhead === 0 ? texts.today : daysAhead === 1 ? texts.tomorrow : texts.on(inWords())
  return texts[kind](when, time)
}

const MINUTE = 60_000
const NOON = 12 * 60
const EVENING = 20 * 60

/** Three hours before, or at 20:00 the evening before when it begins before noon. */
export const remindAt = (startsAt: number) => {
  const { day, minutes } = localTime(startsAt)
  if (minutes >= NOON) return startsAt - 3 * 60 * MINUTE
  const about = startsAt - (minutes + 24 * 60 - EVENING) * MINUTE
  // The clocks can have changed during that night.
  const found = localTime(about)
  return about + ((day - 1 - found.day) * 24 * 60 + EVENING - found.minutes) * MINUTE
}
