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

/** What the check can ask for. Left and right are the person's own. */
export const MOVES = ["left", "right", "up", "down", "smile", "blink"] as const
export const Move = Schema.Literals(MOVES)
export type Move = typeof Move.Type

/** How many of the moves one check asks for. */
export const MOVES_IN_A_CHECK = 4

/** One try. The server picks the moves, so a video made beforehand can't know them. */
export const FaceCheckStart = Schema.Struct({
  /** Works once, for this account and a short time. */
  code: Schema.String,
  moves: Schema.Array(Move),
})
export type FaceCheckStart = typeof FaceCheckStart.Type

/**
 * Whether Apple says that this is our own app, unchanged. It says nothing about the face. Phones
 * where that doesn't work say why, so that we notice when it stops working.
 */
export const AppProof = Schema.Union([
  Schema.TaggedStruct("AppAttest", {
    key: Schema.String.check(Schema.isMaxLength(100)),
    /** What Apple signed over the code, in base64. */
    attestation: Schema.String.check(Schema.isMaxLength(40_000)),
  }),
  Schema.TaggedStruct("None", { why: Schema.String.check(Schema.isMaxLength(100)) }),
])
export type AppProof = typeof AppProof.Type

/**
 * What the phone hands in after the check: that it was passed, and nothing about
 * the face. The code shows that a check was begun, and the proof that our own app says so.
 * A provider's check would add its own kind, with a signature to verify.
 */
export const FaceCheckResult = Schema.TaggedStruct("OnPhone", {
  /** Apps from before 28 December 2026 send none. Only test servers believe them. */
  code: Schema.optionalKey(Schema.String),
  proof: Schema.optionalKey(AppProof),
})
export type FaceCheckResult = typeof FaceCheckResult.Type

/** The code or the proof doesn't count, so the check has to be done again. */
export class FaceCheckExpired extends Schema.TaggedError<FaceCheckExpired>()(
  "FaceCheckExpired",
  {},
) {}
