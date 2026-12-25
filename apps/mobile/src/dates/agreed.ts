import type { Message } from "@tact/api"
import type { Thread } from "../chat/thread.ts"
import { nextDays, startOf } from "./days.ts"

/** Accents and apostrophes are often left out on a phone, so nothing here has them. */
const wordsOf = (text: string): ReadonlyArray<string> =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\p{M}'’ʼ`]/gu, "")
    .replaceAll("ł", "l")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)

const list = (words: string) => new Set(wordsOf(words))

// People write in any language, whatever the app is set to.
const WEEKDAYS = [
  "sunday niedziela niedzielę niedzieli неділя неділю неділі воскресенье воскресенья sonntag domingo",
  "monday poniedziałek poniedziałku понеділок понеділка понедельник понедельника montag lunes",
  "tuesday wtorek wtorku вівторок вівторка вторник вторника dienstag martes",
  "wednesday środa środę środy середа середу середи среда среду среды mittwoch miércoles",
  "thursday czwartek czwartku четвер четверга четверг donnerstag jueves",
  "friday piątek piątku п'ятниця п'ятницю п'ятниці пятница пятницу пятницы freitag viernes",
  "saturday sobota sobotę soboty субота суботу суботи суббота субботу субботы samstag sonnabend sábado",
].map(list)
const TODAY = list("today tonight dziś dzisiaj сьогодні сегодня heute hoy")
const TOMORROW = list("tomorrow jutro завтра morgen mañana")
const IN_TWO_DAYS = list("pojutrze післязавтра послезавтра übermorgen")
/** Before these words, "morgen" and "mañana" are a part of the day. */
const MORNING = list("guten la esta heute")

/** A day that is over, one of every week, or one that may be this week or the next. */
const OTHER_DAY = list(`
  last was were yesterday every each next
  ostatni ostatnia ostatnio zeszły zeszła zeszłą był była było byłem byłam wczoraj każdy każda każdą
  przyszły przyszła przyszłą następny następna następną
  минулий минула минулу минулої був була було вчора кожен кожна кожну наступний наступна наступну
  прошлый прошлая прошлую прошлой был была было вчера каждый каждая каждую следующий следующая следующую
  letzten letzter war gestern jeden jeder nächsten nächster
  pasado fue ayer cada todos próximo
`)
const NO = list(`
  no not cant dont wont doesnt isnt but maybe unfortunately sorry
  nie ale może niestety
  ні не але може можливо нажаль
  нет но может возможно увы
  nein nicht kein keine aber vielleicht leider
  pero quizás quizá tampoco
`)
const YES = list(`
  yes yeah yep yup sure ok okay okey deal perfect great gladly definitely absolutely
  tak jasne pewnie chętnie super dobrze dobra zgoda świetnie
  так звісно добре давай залюбки гаразд згода супер домовились домовилися
  да конечно хорошо ок окей отлично договорились
  ja gern gerne klar passt perfekt
  sí claro vale perfecto genial venga dale
`)

/** How many messages it can be back. */
const RECENT = 10

/** The days that a message names, as the number of days after it was sent. */
const daysIn = (words: ReadonlyArray<string>, sentAt: number): ReadonlySet<number> => {
  const today = new Date(sentAt).getDay()
  const days = words.flatMap((word, at) => {
    const before = words[at - 1] ?? ""
    if (TODAY.has(word)) return [0]
    if (IN_TWO_DAYS.has(word)) return [2]
    if (TOMORROW.has(word)) {
      if (before === "after" || before === "pasado") return [2]
      return MORNING.has(before) ? [] : [1]
    }
    const weekday = WEEKDAYS.findIndex((names) => names.has(word))
    return weekday < 0 ? [] : [(weekday - today + 7) % 7]
  })
  return new Set(days)
}

const has = (words: ReadonlyArray<string>, some: ReadonlySet<string>) =>
  words.some((word) => some.has(word))

const isYes = (words: ReadonlyArray<string>) => has(words.slice(0, 2), YES) && !has(words, NO)

/** One day that both messages can mean, or null. */
const dayOf = (asked: Message, answer: Message) => {
  const question = wordsOf(asked.text)
  const said = wordsOf(answer.text)
  if (!asked.text.includes("?") || !isYes(said) || has(question, NO)) return null
  // "Pasado mañana" is not over yet.
  const isOther = question.some(
    (word, at) => OTHER_DAY.has(word) && !(word === "pasado" && question[at + 1] === "manana"),
  )
  if (isOther) return null
  const offered = daysIn(question, asked.sentAt)
  const picked = daysIn(said, answer.sentAt)
  const both = picked.size === 0 ? offered : [...picked].filter((day) => offered.has(day))
  const days = [...both]
  if (days.length !== 1 || (picked.size > 0 && picked.size !== days.length)) return null
  return nextDays(asked.sentAt)[days[0] ?? 0] ?? null
}

/**
 * The day that the two just seem to have agreed on, at midnight, or null. It rather misses
 * one than asks about something that nobody said. Only this phone reads the messages for it.
 */
export const agreedDay = ({ phase, status, messages, leaving }: Thread, now: number) => {
  if (phase !== "open" || leaving !== null || status === null) return null
  if (status.paused || status.date !== null) return null
  const recent = messages.slice(-RECENT)
  for (let at = recent.length - 1; at >= 0; at--) {
    const asked = recent[at] as Message
    if (daysIn(wordsOf(asked.text), asked.sentAt).size === 0) continue
    // The answer can name the day again: "Yes, Saturday." Then the question is before it.
    if (!asked.text.includes("?") && isYes(wordsOf(asked.text))) continue
    const answer = recent.slice(at + 1).find(({ from }) => from !== asked.from)
    if (answer === undefined) return null
    const after = recent.slice(recent.indexOf(answer) + 1)
    if (after.some(({ text }) => has(wordsOf(text), NO))) return null
    const day = dayOf(asked, answer)
    if (day === null) return null
    return startOf(day, "23:00") > now ? day : null
  }
  return null
}
