import type { AppealReason, DateIdea, Measure, ReportReason } from "@tact/api"
import type { CopiedDate, LogEntry } from "@tact/api/moderation"

export const reasons: Record<ReportReason, string> = {
  threats: "Threats or insults",
  sexual: "Unwanted sexual content",
  fake: "Not who they say they are",
  money: "Asks for money or sells",
  under18: "Seems to be under 18",
  other: "Something else",
}

export const measures: Record<Measure, string> = {
  warning: "Warning",
  faceCheck: "New face check",
  photo: "Refused photo or video",
  closed: "Account closed",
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

export const deeds: Record<LogEntry["did"], string> = {
  openedCase: "Opened a case",
  openedPhoto: "Opened a photo or video",
  decidedCase: "Decided a case",
  decidedPhoto: "Decided about a photo or video",
  decidedAppeal: "Answered an appeal",
  lockedMaterial: "Locked material for the police",
}

export const outcomes: Record<string, string> = {
  nothing: "Nothing was wrong",
  warning: measures.warning,
  faceCheck: measures.faceCheck,
  closed: measures.closed,
  shown: "Shown",
  blurred: "Shown blurred",
  refused: "Refused",
  reversed: "Taken back",
  rejected: "Stays as it was",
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

/** Enough of an id to tell two people apart. */
export const shortId = (id: string) => id.slice(-6)
