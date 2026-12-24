import { Schema } from "effect"
import { UserId } from "./ids.ts"
import { Photo } from "./photo.ts"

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
