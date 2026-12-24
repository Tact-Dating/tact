import { Schema } from "effect"

/** What someone can say about the other person after a date that they liked. Only good things. */
export const Badge = Schema.Literals([
  "funny",
  "sexy",
  "kind",
  "smart",
  "listener",
  "stories",
  "onTime",
  "likePhotos",
])
export type Badge = typeof Badge.Type

/** So many can be picked after one date, and others see so many of one person. */
export const MAX_BADGES = 3

/** A badge is there once so many different people have picked it. */
export const PICKS_FOR_BADGE = 3
