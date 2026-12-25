import { DecisionId, type UserId } from "@tact/api"

/** Belongs to the same region as the person it is about. */
export const newDecisionId = (about: UserId) =>
  DecisionId.make(`${about.slice(0, about.indexOf("_"))}_decision_${crypto.randomUUID()}`)
