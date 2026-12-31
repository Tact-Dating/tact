import { Duration, Effect, Schema } from "effect"
import { UserId } from "./ids.ts"
import { knownOrNull } from "./known.ts"
import { Spot } from "./places.ts"

/** Made by the phone, so that asking twice after a lost connection asks once. */
export const DateId = Schema.String.check(Schema.isUUID()).pipe(Schema.brand("DateId"))
export type DateId = typeof DateId.Type

export const DateIdea = Schema.Literals([
  "coffee",
  "movie",
  "walk",
  "dessert",
  "dinner",
  "museum",
  "bowling",
  "concert",
  // Nobody can pick it anymore, but dates from before have it.
  "records",
])
export type DateIdea = typeof DateIdea.Type

/** In the order in which they are offered. */
export const DATE_IDEAS = DateIdea.literals.filter((idea) => idea !== "records")

export const MAX_PLACE_LENGTH = 80

/** So many days can be picked, today included. */
export const DATE_DAYS = 14

/** How often one person can ask in one chat within a day. */
export const DATES_A_DAY = 5

/** So many times can be offered at once. The other person picks one. */
export const MAX_DATE_TIMES = 3

/** A chat with an agreed date stays open for so long after it. */
export const OPEN_AFTER_DATE = Duration.hours(24)

/** What someone suggests. Times are milliseconds since 1970. */
export const DatePlan = Schema.Struct({
  /** When it begins. Until someone has picked, this is the last of `times`. */
  startsAt: Schema.Int,
  /** All that were offered, the earliest first. Empty from apps that can offer only one. */
  times: Schema.Array(Schema.Int)
    .check(Schema.isMaxLength(MAX_DATE_TIMES))
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed([]))),
  /** Without one, the place says what it is about. An app also leaves out one that it is too old for. */
  idea: knownOrNull(DateIdea),
  /** A place or an idea of their own. Empty when they left it out. */
  place: Schema.String.check(
    Schema.isMaxLength(MAX_PLACE_LENGTH),
    Schema.makeFilter((place: string) => place === place.trim() || "Spaces around it"),
  ),
})
export type DatePlan = typeof DatePlan.Type

/**
 * Where on the map that place is. Null when they only wrote it or left it out. It is not in
 * `DatePlan`, because copies for reports and of ended chats have to do without it.
 */
export const DateSpot = Schema.NullOr(Spot).pipe(
  Schema.withDecodingDefaultKey(Effect.succeed(null)),
)

/** The last date that someone asked for in a chat. Both people see all of it. */
export const ChatDate = Schema.Struct({
  id: DateId,
  ...DatePlan.fields,
  spot: DateSpot,
  askedBy: UserId,
  /** They were asked themselves, and suggest something else instead. */
  instead: Schema.Boolean.pipe(Schema.withDecodingDefaultKey(Effect.succeed(false))),
  state: Schema.Literals(["asked", "agreed", "declined", "cancelled"]),
  /** Who said no or cancelled. */
  endedBy: Schema.NullOr(UserId),
  /** The last message before it got into this state, or 0. It says where the date stands in the chat. */
  after: Schema.Int,
  /** From when on both are asked whether it is still on. Null when they agreed too late for that. */
  stillOnFrom: Schema.NullOr(Schema.Int),
  /** Who said that they will be there. */
  coming: Schema.Array(UserId),
  /** Whose phone was at the place around the time of the date. */
  hereBy: Schema.Array(UserId).pipe(Schema.withDecodingDefaultKey(Effect.succeed([]))),
  /**
   * Only this person has come so far. If the other one doesn't come until then, they can say
   * so. Null when both or nobody came, once it is said, and where missed dates don't count.
   */
  waiting: Schema.NullOr(Schema.Struct({ by: UserId, until: Schema.Int })).pipe(
    Schema.withDecodingDefaultKey(Effect.succeed(null)),
  ),
  /** From when on both are asked how it went. */
  howFrom: Schema.NullOr(Schema.Int),
  /** Both said so. If only one did, nobody learns it. */
  bothLiked: Schema.Boolean,
})
export type ChatDate = typeof ChatDate.Type

/** The times that can still be picked. */
export const openTimes = (
  { startsAt, times }: Pick<ChatDate, "startsAt" | "times">,
  now: number,
): ReadonlyArray<number> => (times.length === 0 ? [startsAt] : times).filter((at) => at > now)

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
  return date.coming.includes(me) || date.hereBy.includes(me) ? null : "stillOn"
}

/** They agreed on it, and it has not begun. */
export const isAhead = (date: ChatDate | null, now: number): date is ChatDate =>
  date !== null && date.state === "agreed" && now < date.startsAt

/** So long before and after its beginning, someone can say "I'm here". People open Tact when they leave home. */
export const HERE_BEFORE = Duration.hours(2)
export const HERE_AFTER = Duration.minutes(90)
/** When the phone says it by itself, then not earlier than this. They could only be passing by. */
export const HERE_BY_ITSELF_BEFORE = Duration.minutes(30)

/** They agreed to meet at a place on the map, and it is about time. */
export const canSayHere = ({ state, spot, startsAt }: ChatDate, now: number) =>
  state === "agreed" &&
  spot !== null &&
  now >= startsAt - Duration.toMillis(HERE_BEFORE) &&
  now < startsAt + Duration.toMillis(HERE_AFTER)

/** So long someone has to wait for the other one, from the beginning of the date on. */
export const WAITS_FOR = Duration.minutes(20)
/** And so long after the beginning they can say it. Their phone has to be there still. */
export const MISSED_UNTIL = Duration.hours(3)

/** They have come and waited, so they can say "They didn't come". */
export const canSayMissed = ({ state, waiting, startsAt }: ChatDate, me: UserId, now: number) =>
  state === "agreed" &&
  waiting?.by === me &&
  now >= waiting.until &&
  now < startsAt + Duration.toMillis(MISSED_UNTIL)

/** The server didn't take a date. */
export const DateRefusal = Schema.Literals([
  /** All times are over, or one is too far away. */
  "time",
  /** They asked DATES_A_DAY times within a day. */
  "tooMany",
  /** The other person asked first, or there is a date already. */
  "taken",
])
export type DateRefusal = typeof DateRefusal.Type
