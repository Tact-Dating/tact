import { Duration, Schema } from "effect"
import { UserId } from "./ids.ts"

/** Made by the phone, so that asking twice after a lost connection asks once. */
export const DateId = Schema.String.check(Schema.isUUID()).pipe(Schema.brand("DateId"))
export type DateId = typeof DateId.Type

export const DateIdea = Schema.Literals(["coffee", "records", "walk", "dessert"])
export type DateIdea = typeof DateIdea.Type

export const MAX_PLACE_LENGTH = 80

/** So many days can be picked, today included. */
export const DATE_DAYS = 14

/** How often one person can ask in one chat within a day. */
export const DATES_A_DAY = 5

/** A chat with an agreed date stays open for so long after it. */
export const OPEN_AFTER_DATE = Duration.hours(24)

/** What someone suggests. Times are milliseconds since 1970. */
export const DatePlan = Schema.Struct({
  startsAt: Schema.Int,
  idea: Schema.NullOr(DateIdea),
  /** A place or an idea of their own. Empty when they left it out. */
  place: Schema.String.check(
    Schema.isMaxLength(MAX_PLACE_LENGTH),
    Schema.makeFilter((place: string) => place === place.trim() || "Spaces around it"),
  ),
})
export type DatePlan = typeof DatePlan.Type

/** The last date that someone asked for in a chat. Both people see all of it. */
export const ChatDate = Schema.Struct({
  id: DateId,
  ...DatePlan.fields,
  askedBy: UserId,
  state: Schema.Literals(["asked", "agreed", "declined", "cancelled"]),
  /** Who said no or cancelled. */
  endedBy: Schema.NullOr(UserId),
  /** The last message before it got into this state, or 0. It says where the date stands in the chat. */
  after: Schema.Int,
  /** From when on both are asked whether it is still on. Null when they agreed too late for that. */
  stillOnFrom: Schema.NullOr(Schema.Int),
  /** Who said that they will be there. */
  coming: Schema.Array(UserId),
  /** From when on both are asked how it went. */
  howFrom: Schema.NullOr(Schema.Int),
  /** Both said so. If only one did, nobody learns it. */
  bothLiked: Schema.Boolean,
})
export type ChatDate = typeof ChatDate.Type

/** How it went, for one of the two. The other one never learns it. */
export const DateOutcome = Schema.Literals([
  "liked",
  "notForMe",
  // It didn't happen:
  "moved",
  "cancelledTogether",
  "iCouldNot",
  "theyDidNotCome",
])
export type DateOutcome = typeof DateOutcome.Type

export const haveMet = (outcome: DateOutcome) => outcome === "liked" || outcome === "notForMe"

/** What a date wants to know from someone. */
export const DateQuestion = Schema.Literals(["answer", "stillOn", "howItWent"])
export type DateQuestion = typeof DateQuestion.Type

/** The server and the phone both ask this, so that they always agree. */
export const dateQuestion = (
  date: ChatDate,
  me: UserId,
  outcome: DateOutcome | null,
  now: number,
): DateQuestion | null => {
  const { state, startsAt, stillOnFrom, howFrom } = date
  if (state === "asked") return date.askedBy !== me && now < startsAt ? "answer" : null
  if (state !== "agreed") return null
  if (howFrom !== null && now >= howFrom) {
    const isOver = now >= startsAt + Duration.toMillis(OPEN_AFTER_DATE)
    return outcome === null && !isOver ? "howItWent" : null
  }
  if (stillOnFrom === null || now < stillOnFrom || now >= startsAt) return null
  return date.coming.includes(me) ? null : "stillOn"
}

/** They agreed on it, and it has not begun. */
export const isAhead = (date: ChatDate | null, now: number): date is ChatDate =>
  date !== null && date.state === "agreed" && now < date.startsAt

/** The server didn't take a date. */
export const DateRefusal = Schema.Literals([
  /** The time is over, or too far away. */
  "time",
  /** They asked DATES_A_DAY times within a day. */
  "tooMany",
  /** The other person asked first, or there is a date already. */
  "taken",
])
export type DateRefusal = typeof DateRefusal.Type
