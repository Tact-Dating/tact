import { Duration, Schema } from "effect"
import { DecisionId, ReportId, UserId } from "./ids.ts"
import { Photo, PhotoId } from "./photo.ts"
import { VIDEO_SECONDS } from "./video.ts"

/** Someone in the list of blocked people. Neither of the two can see the other. */
export const BlockedPerson = Schema.Struct({
  id: UserId,
  /** Null when they never had a chat, because the feed shows no names. */
  name: Schema.NullOr(Schema.String),
  age: Schema.Int,
  /** Null when there is none that the person who blocked them could see. */
  photo: Schema.NullOr(Photo),
})
export type BlockedPerson = typeof BlockedPerson.Type

/** How long someone can still be reported after the chat with them has ended: as long as its copy stays. */
export const ENDED_CHATS_STAY = Duration.days(90)

/** Someone from a chat that is over. It isn't said how it ended, or who ended it. */
export const EndedChat = Schema.Struct({
  id: UserId,
  name: Schema.String,
  /** In milliseconds since 1970. */
  endedAt: Schema.Int,
})
export type EndedChat = typeof EndedChat.Type

/** In the order the app shows them. Moderators see "under18" before all others. */
export const ReportReason = Schema.Literals([
  "threats",
  "sexual",
  "fake",
  "money",
  "under18",
  "other",
])
export type ReportReason = typeof ReportReason.Type

export const MAX_REPORT_NOTE = 500

export const ReportNote = Schema.String.check(Schema.isMaxLength(MAX_REPORT_NOTE))

/** Which page of a profile was open when someone wanted to report it. Moderators see it marked. */
export const ReportedPage = Schema.Union([
  /** The main photo, where there is one, with the words about themselves. */
  Schema.Struct({ page: Schema.Literal("first"), photo: Schema.NullOr(PhotoId) }),
  Schema.Struct({ page: Schema.Literal("photo"), photo: PhotoId }),
  Schema.Struct({
    page: Schema.Literal("video"),
    video: PhotoId,
    /** How far it had played, in seconds. */
    second: Schema.Finite.check(Schema.isBetween({ minimum: 0, maximum: VIDEO_SECONDS.max + 1 })),
  }),
  /** The last page, with what they picked about themselves. */
  Schema.Struct({ page: Schema.Literal("details") }),
])
export type ReportedPage = typeof ReportedPage.Type

/** What a moderator can do about someone. */
export const Measure = Schema.Literals([
  "warning",
  /** Nobody sees them until they pass a new one. */
  "faceCheck",
  /** One of their photos or their video was refused. */
  "photo",
  /** The same for something they sent in a chat. It is deleted, so nobody can look again. */
  "chatPhoto",
  /** They can only ask for another look, sign out, or delete the account. */
  "closed",
])
export type Measure = typeof Measure.Type

export const MAX_DECISION_NOTE = 500

/** What the moderator adds in their own words. The person reads it, so nobody is named. */
export const DecisionNote = Schema.String.check(Schema.isMaxLength(MAX_DECISION_NOTE))

/** In the order the app shows them. */
export const AppealReason = Schema.Literals(["notMe", "joke", "revenge", "other"])
export type AppealReason = typeof AppealReason.Type

export const MAX_APPEAL_NOTE = 500

export const AppealNote = Schema.String.check(Schema.isMaxLength(MAX_APPEAL_NOTE))

/** The terms promise both. */
export const APPEAL_WITHIN = Duration.days(183)
export const APPEAL_ANSWERED_WITHIN = Duration.days(14)

/** A decision, as the person it is about sees it. It never says who reported them. */
export const Decision = Schema.Struct({
  id: DecisionId,
  measure: Measure,
  /** What it was about. The same list as for reports. */
  rule: ReportReason,
  /** Can be empty. */
  note: Schema.String,
  decidedAt: Schema.Int,
  /** Each decision can be appealed once. A refused photo has its own way, see AskAboutPhoto. */
  appeal: Schema.Literals(["possible", "waiting", "rejected", "reversed", "tooLate"]),
})
export type Decision = typeof Decision.Type

/** What became of a report, for the person who sent it. */
export const ReportAnswer = Schema.Struct({
  id: ReportId,
  /** Null when they never had a chat, because the feed shows no names. */
  name: Schema.NullOr(Schema.String),
  /** Whether we did something. What it was stays between us and the other person. */
  acted: Schema.Boolean,
})
export type ReportAnswer = typeof ReportAnswer.Type

/** What someone has not read yet. */
export const SafetyNews = Schema.Struct({
  decisions: Schema.Array(Decision),
  answers: Schema.Array(ReportAnswer),
})
export type SafetyNews = typeof SafetyNews.Type
