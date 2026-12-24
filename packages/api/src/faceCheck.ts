import { Schema } from "effect"

/**
 * Until it is "passed", someone can look around, but nobody sees them and they
 * can't like or chat. The check is no step of sign-up, because it can wait.
 */
export const FaceCheck = Schema.Struct({
  state: Schema.Literals([
    "notDone",
    "passed",
    /** A moderator asked for a new one. It counts like "notDone" until then. */
    "neededAgain",
  ]),
  /** The last time it was passed, in milliseconds since 1970. */
  passedAt: Schema.NullOr(Schema.Int),
})
export type FaceCheck = typeof FaceCheck.Type

/**
 * What the phone hands in after the check: that it was passed, and nothing about
 * the face. The server has to believe the phone, so a changed app can lie here. A
 * provider's check would add its own kind, with a signature to verify.
 */
export const FaceCheckResult = Schema.TaggedStruct("OnPhone", {})
export type FaceCheckResult = typeof FaceCheckResult.Type
