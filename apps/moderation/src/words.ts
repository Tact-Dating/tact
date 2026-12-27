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
import type { CopiedDate, LogEntry, WhyKept } from "@tact/api/moderation"

export const reasons: Record<ReportReason, string> = {
  threats: "Threats or insults",
  sexual: "Unwanted sexual content",
  fake: "Not who they say they are",
  money: "Asks for money or sells",
  under18: "Seems to be under 18",
  other: "Something else",
}

export const rules: Record<DecisionRule, string> = { ...reasons, missedDate: "Missed a date" }

export const measures: Record<Measure, string> = {
  warning: "Warning",
  faceCheck: "New face check",
  photo: "Refused photo or video",
  chatPhoto: "Refused photo or video in a chat",
  closed: "Account closed",
  missedDate: "Warning for a missed date",
  noMessages: "No messages for a while",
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

export const deeds: Record<LogEntry["did"], string> = {
  openedCase: "Opened a case",
  openedPhoto: "Opened a photo or video",
  decidedCase: "Decided a case",
  decidedPhoto: "Decided about a photo or video",
  decidedAppeal: "Answered an appeal",
  decidedMissed: "Decided about a missed date",
  searchedDecisions: "Looked up whom an appeal by email is from",
  wroteDownAppeal: "Wrote down an appeal by email",
  lockedMaterial: "Locked material for the police",
  searchedCopies: "Looked for kept copies",
  openedChat: "Opened an ended chat",
  heldChat: "Put an ended chat on hold",
  releasedChat: "Ended the hold of a chat",
  openedProfile: "Opened a deleted profile",
  heldProfile: "Put a deleted profile on hold",
  releasedProfile: "Ended the hold of a deleted profile",
}

export const whys: Record<WhyKept, string> = {
  report: "A report",
  order: "A written order from a court or prosecutor",
  danger: "Someone's life is in danger",
}

const outcomes: Record<string, string> = {
  nothing: "Nothing was wrong",
  warning: measures.warning,
  faceCheck: measures.faceCheck,
  closed: measures.closed,
  day: "No messages for 24 hours",
  week: "No messages for 7 days",
  shown: "Shown",
  blurred: "Shown blurred",
  refused: "Refused",
  reversed: "Taken back",
  rejected: "Stays as it was",
}

/** What the log says after a deed. A reason starts with one of `whys`. */
export const outcomeOf = (outcome: string) => {
  const [, why, because] = /^(report|order|danger): (.*)$/s.exec(outcome) ?? []
  if (why === "report" || why === "order" || why === "danger") return `${whys[why]}. ${because}`
  return outcomes[outcome] ?? outcome
}

const dayFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium" })
const timeFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" })
export const dayOf = (time: number) => dayFormat.format(time)
export const timeOf = (time: number) => timeFormat.format(time)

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
