import { Schema } from "effect"

/**
 * User and chat ids start with the region that holds them, like "eu_0b0e7a52-…",
 * so it is always clear where someone's data lives.
 */
const REGIONAL_ID = /^[a-z]{2}_[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/

export const UserId = Schema.String.check(Schema.isPattern(REGIONAL_ID)).pipe(
  Schema.brand("UserId"),
)
export type UserId = typeof UserId.Type

export const ChatId = Schema.String.check(Schema.isPattern(REGIONAL_ID)).pipe(
  Schema.brand("ChatId"),
)
export type ChatId = typeof ChatId.Type

export const ReportId = Schema.String.check(Schema.isPattern(REGIONAL_ID)).pipe(
  Schema.brand("ReportId"),
)
export type ReportId = typeof ReportId.Type

/** A decision of a moderator. */
export const DecisionId = Schema.String.check(Schema.isPattern(REGIONAL_ID)).pipe(
  Schema.brand("DecisionId"),
)
export type DecisionId = typeof DecisionId.Type
