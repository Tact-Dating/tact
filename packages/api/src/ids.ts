import { Schema } from "effect"

/**
 * An id says which region holds the data and what it stands for, like "eu_user_0b0e7a52-…",
 * so nobody mixes them up. The first ones, from the test server, have only the region.
 */
const idOf = (type: string) =>
  Schema.String.check(
    Schema.isPattern(new RegExp(`^[a-z]{2}_(${type}_)?[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$`)),
  )

export const UserId = idOf("user").pipe(Schema.brand("UserId"))
export type UserId = typeof UserId.Type

export const ChatId = idOf("chat").pipe(Schema.brand("ChatId"))
export type ChatId = typeof ChatId.Type

export const ReportId = idOf("report").pipe(Schema.brand("ReportId"))
export type ReportId = typeof ReportId.Type

/** A decision of a moderator. */
export const DecisionId = idOf("decision").pipe(Schema.brand("DecisionId"))
export type DecisionId = typeof DecisionId.Type
