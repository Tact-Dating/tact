import type {
  AppealReason,
  DateIdea,
  DecisionRule,
  Drinking,
  HereFor,
  Measure,
  ReportReason,
  Taste,
} from "@tact/api"
import type { CopiedDate, WhyKept } from "@tact/api/moderation"

export const reasons: Record<ReportReason, string> = {
  threats: "Threats or insults",
  sexual: "Unwanted sexual content",
  fake: "Not who they say they are",
  money: "Asks for money or sells",
  under18: "Seems to be under 18",
  other: "Something else",
}

export const rules: Record<DecisionRule, string> = {
  ...reasons,
  missedDate: "Missed a date",
  cancelled: "Cancelled dates again and again",
}

export const measures: Record<Measure, string> = {
  warning: "Warning",
  faceCheck: "New face check",
  photo: "Refused photo or video",
  chatPhoto: "Refused photo or video in a chat",
  closed: "Account closed",
  missedDate: "Warning for a missed date",
  noMessages: "No messages for a while",
  noDates: "No new dates for a week",
}

export const appealReasons: Record<AppealReason, string> = {
  notMe: "It wasn't me",
  joke: "It was a joke",
  revenge: "Someone is getting back at me",
  other: "Something else",
}

export const ideas: Record<DateIdea, string> = {
  coffee: "Coffee",
  records: "Listening to records",
  walk: "A walk",
  dessert: "Dessert",
  movie: "Movie",
  dinner: "Dinner",
  museum: "Museum",
  bowling: "Bowling",
  concert: "Concert",
}

export const dateStates: Record<CopiedDate["state"], string> = {
  asked: "No answer yet",
  agreed: "They agreed",
  declined: "Declined",
  cancelled: "Cancelled",
  takenBack: "Taken back",
}

export const hopes: Record<HereFor, string> = {
  date: "A date",
  longTerm: "Long term",
  casual: "Something casual",
  friends: "New friends",
  talking: "Just talking",
  letsSee: "Let's see",
}

export const tasteWords: Record<Taste, string> = {
  conversation: "Good talks",
  humor: "Humor",
  curiosity: "Curiosity",
  music: "Good music",
  voice: "A nice voice",
  dancing: "Dancing",
  cooking: "Cooking",
  adventures: "Adventures",
  animals: "Loves animals",
  movies: "Movies",
  cuddles: "Cuddles",
  singing: "Loves to sing",
  hands: "Good with hands",
  neighbors: "Waking the neighbors",
  breakfast: "Breakfast",
  kisses: "Slow kisses",
  teasing: "Being teased",
  leading: "Taking the lead",
  following: "Letting you lead",
  nightSwims: "Night swims",
  massages: "Long massages",
  losingAtCards: "Losing at cards",
  blindfolds: "Blindfolds",
  whispering: "Whispers in the ear",
  knots: "Tying knots",
  upLate: "Up all night",
}

export const drinks: Record<Drinking, string> = {
  never: "Not drinking",
  sometimes: "Drinks sometimes",
  often: "Drinks often",
}

export const whys: Record<WhyKept, string> = {
  report: "A report",
  order: "A written order from a court or prosecutor",
  danger: "Someone's life is in danger",
}

const dayFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium" })
const timeFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" })
export const dayOf = (time: number) => dayFormat.format(time)
export const timeOf = (time: number) => timeFormat.format(time)

const clockFormat = new Intl.DateTimeFormat("en-GB", { timeStyle: "short" })
const weekdayFormat = new Intl.DateTimeFormat("en-GB", { weekday: "long" })
const longDayFormat = new Intl.DateTimeFormat("en-GB", {
  weekday: "long",
  day: "numeric",
  month: "long",
})
const shortDayFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" })
export const shortDay = (time: number) => shortDayFormat.format(time)
/** Like "15:39" for today, "26 Dec, 15:39" for this year, and with the year before that. */
export const shortTime = (time: number, now: number) => {
  if (startOfDay(time) === startOfDay(now)) return clockTime(time)
  const isThisYear = new Date(time).getFullYear() === new Date(now).getFullYear()
  return `${isThisYear ? shortDay(time) : dayOf(time)}, ${clockTime(time)}`
}

export const clockTime = (time: number) => clockFormat.format(time)
/** Like "Wednesday", for a day less than a week away. */
export const untilDay = (time: number) => weekdayFormat.format(time)
export const longDay = (time: number) => longDayFormat.format(time)

const startOfDay = (time: number) => new Date(time).setHours(0, 0, 0, 0)

/** Like "Today", "Yesterday" or "Monday 28 December". */
export const dayName = (time: number, now: number) => {
  const today = startOfDay(now)
  if (time >= today) return "Today"
  // A bit less than a day before today is yesterday, also when the clocks change.
  return time >= startOfDay(today - 1) ? "Yesterday" : longDay(time)
}

const HOUR = 60 * 60 * 1000

export const waitingFor = (since: number, now: number) => {
  const hours = Math.floor((now - since) / HOUR)
  if (hours < 1) return "less than an hour"
  if (hours < 48) return hours === 1 ? "1 hour" : `${hours} hours`
  return `${Math.floor(hours / 24)} days`
}

/** How far into a video, like 0:07. */
export const clockOf = (second: number) =>
  `${Math.floor(second / 60)}:${String(Math.floor(second % 60)).padStart(2, "0")}`

/** Enough of an id to tell two people apart. */
export const shortId = (id: string) => id.slice(-6)
