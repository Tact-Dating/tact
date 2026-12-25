/** Calls for the moderators' page. The app never makes them. */
import { Context, Schema } from "effect"
import { Rpc, RpcGroup, RpcMiddleware } from "effect/rpc"
import { Unauthorized } from "./auth.ts"
import { Message } from "./chat.ts"
import { ChatDate, DatePlan } from "./dates.ts"
import { FaceCheck } from "./faceCheck.ts"
import { DecisionId, ReportId, UserId } from "./ids.ts"
import { PhotoId, PhotoState } from "./photo.ts"
import { ProfileDetails } from "./profile.ts"
import { AppealReason, DecisionNote, Measure, ReportedPage, ReportReason } from "./safety.ts"

/** Who is working on the page. Written into every entry of the log. */
export class CurrentModerator extends Context.Service<
  CurrentModerator,
  { readonly name: string }
>()("@tact/api/CurrentModerator") {}

export class ModeratorAuthentication extends RpcMiddleware.Service<
  ModeratorAuthentication,
  { provides: CurrentModerator }
>()("@tact/api/ModeratorAuthentication", { error: Unauthorized }) {}

/** Someone else was faster, or this was never there. The page loads the queue again. */
export class NothingToDecide extends Schema.TaggedError<NothingToDecide>()("NothingToDecide", {}) {}

/** All open reports about one person. */
export const WaitingCase = Schema.Struct({
  about: UserId,
  reports: Schema.Int,
  reasons: Schema.Array(ReportReason),
  /** The oldest one. */
  since: Schema.Int,
})
export type WaitingCase = typeof WaitingCase.Type

export const WaitingAppeal = Schema.Struct({
  decision: DecisionId,
  about: UserId,
  measure: Measure,
  since: Schema.Int,
  /** Who made the decision. Somebody else should look now, if there is somebody else. */
  decidedBy: Schema.String,
})
export type WaitingAppeal = typeof WaitingAppeal.Type

export const WaitingPhoto = Schema.Struct({
  id: PhotoId,
  isVideo: Schema.Boolean,
  /** "checking" when no check has looked at it, "asked" when its owner wants a person to. */
  state: PhotoState,
  since: Schema.Int,
  /** The moderator who refused it before, if one did. */
  refusedBy: Schema.NullOr(Schema.String),
  /** Set when it was sent in a chat. It is gone when the chat ends, unless that is kept. */
  chat: Schema.NullOr(Schema.Struct({ endsAt: Schema.NullOr(Schema.Int) })),
})
export type WaitingPhoto = typeof WaitingPhoto.Type

/** What waits for a moderator, the most urgent first. */
export const Queue = Schema.Struct({
  cases: Schema.Array(WaitingCase),
  appeals: Schema.Array(WaitingAppeal),
  photos: Schema.Array(WaitingPhoto),
})
export type Queue = typeof Queue.Type

export const ShownFile = Schema.Struct({
  id: PhotoId,
  isVideo: Schema.Boolean,
  state: PhotoState,
  /** What others read while they watch a video, one after the other. */
  captions: Schema.Array(Schema.String),
  path: Schema.String,
})
export type ShownFile = typeof ShownFile.Type

const { tastes, languages, drinking, height } = ProfileDetails.fields

/** What a person's profile said. Never who they want to meet, and never a login. */
export const ProfileCopy = Schema.Struct({
  name: Schema.String,
  age: Schema.Int,
  details: Schema.Struct({
    hereFor: ProfileDetails.fields.hereFor,
    line: Schema.String,
    /** The last page of the profile. Reports from before it was copied lack these. */
    tastes: Schema.optionalKey(tastes),
    languages: Schema.optionalKey(languages),
    drinking: Schema.optionalKey(drinking),
    height: Schema.optionalKey(height),
  }),
})
export type ProfileCopy = typeof ProfileCopy.Type

/** A date that someone asked for in the chat. How it went is only for the two themselves. */
export const CopiedDate = Schema.Struct({
  ...DatePlan.fields,
  askedBy: UserId,
  askedAt: Schema.Int,
  state: Schema.Literals([...ChatDate.fields.state.literals, "takenBack"]),
  /** Who said no, cancelled or took it back. */
  endedBy: ChatDate.fields.endedBy,
})
export type CopiedDate = typeof CopiedDate.Type

/** What the person who reported was looking at. */
export const CopiedPage = Schema.Struct({
  open: ReportedPage,
  /** What stood on the video at that moment. */
  caption: Schema.NullOr(Schema.String),
})
export type CopiedPage = typeof CopiedPage.Type

export const CaseReport = Schema.Struct({
  id: ReportId,
  reason: ReportReason,
  note: Schema.String,
  reportedAt: Schema.Int,
  closedAt: Schema.NullOr(Schema.Int),
  /** Who reported it. An id, so that several reports from one person can be noticed. */
  from: UserId,
  /** Null once the copies are deleted. */
  copy: Schema.NullOr(
    Schema.Struct({
      profile: ProfileCopy,
      messages: Schema.Array(Message),
      dates: Schema.Array(CopiedDate),
      files: Schema.Array(ShownFile),
      /** Null when it didn't come from a profile, or from an older app. */
      page: Schema.NullOr(CopiedPage),
    }),
  ),
})
export type CaseReport = typeof CaseReport.Type

export const PastDecision = Schema.Struct({
  id: DecisionId,
  measure: Measure,
  rule: ReportReason,
  note: Schema.String,
  decidedAt: Schema.Int,
  decidedBy: Schema.String,
  appeal: Schema.NullOr(
    Schema.Struct({
      reason: AppealReason,
      note: Schema.String,
      sentAt: Schema.Int,
      /** Null while it waits. */
      reversed: Schema.NullOr(Schema.Boolean),
      answeredBy: Schema.NullOr(Schema.String),
    }),
  ),
})
export type PastDecision = typeof PastDecision.Type

export const Case = Schema.Struct({
  about: UserId,
  /** Null when the account is deleted. */
  now: Schema.NullOr(
    Schema.Struct({
      profile: ProfileCopy,
      files: Schema.Array(ShownFile),
      faceCheck: FaceCheck.fields.state,
      closed: Schema.Boolean,
      since: Schema.Int,
    }),
  ),
  /** The material is kept for the authorities, and nothing of it is shown here. */
  locked: Schema.Boolean,
  reports: Schema.Array(CaseReport),
  decisions: Schema.Array(PastDecision),
})
export type Case = typeof Case.Type

export const LogEntry = Schema.Struct({
  number: Schema.Int,
  at: Schema.Int,
  moderator: Schema.String,
  did: Schema.Literals([
    "openedCase",
    "openedPhoto",
    "decidedCase",
    "decidedPhoto",
    "decidedAppeal",
    "lockedMaterial",
  ]),
  about: UserId,
  /** What was decided, like "warning" or "refused". Empty for opening something. */
  outcome: Schema.String,
})
export type LogEntry = typeof LogEntry.Type

export const LOG_PAGE = 100

/** Who looks at new photos and videos on a test server, before others see them. */
export const WhoLooks = Schema.Literals(["nobody", "ai", "moderators"])
export type WhoLooks = typeof WhoLooks.Type

export class ModerationRpcs extends RpcGroup.make(
  Rpc.make("GetQueue", {
    success: Schema.Struct({
      moderator: Schema.String,
      queue: Queue,
      /** Null on a server for real people, where nobody can switch the check off. */
      whoLooks: Schema.NullOr(Schema.Struct({ now: WhoLooks, hasAi: Schema.Boolean })),
    }),
  }),
  /** Does nothing on a server for real people. */
  Rpc.make("SetWhoLooks", { payload: { who: WhoLooks } }),
  /** Only for someone with a report or a decision. Opening it is written into the log. */
  Rpc.make("OpenCase", {
    payload: { about: UserId },
    success: Case,
    error: NothingToDecide,
  }),
  /** Closes these reports. Null as the measure means that nothing was wrong. */
  Rpc.make("DecideCase", {
    payload: {
      /** Made by the page, so that sending it twice decides once. */
      id: DecisionId,
      about: UserId,
      reports: Schema.Array(ReportId).check(Schema.isMinLength(1), Schema.isMaxLength(500)),
      measure: Schema.NullOr(Schema.Literals(["warning", "faceCheck", "closed"])),
      rule: ReportReason,
      note: DecisionNote,
    },
    error: NothingToDecide,
  }),
  Rpc.make("DecideAppeal", {
    payload: { id: DecisionId, reversed: Schema.Boolean },
    error: NothingToDecide,
  }),
  /** Only one that waits. Opening it is written into the log. */
  Rpc.make("OpenPhoto", {
    payload: { id: PhotoId },
    success: Schema.Struct({ about: UserId, file: ShownFile, isInChat: Schema.Boolean }),
    error: NothingToDecide,
  }),
  Rpc.make("DecidePhoto", {
    payload: {
      decision: DecisionId,
      id: PhotoId,
      state: Schema.Literals(["shown", "blurred", "refused"]),
      rule: ReportReason,
      note: DecisionNote,
    },
    error: NothingToDecide,
  }),
  /**
   * For sexual material with someone under 18. Closes the account at once, and keeps the
   * material away from this page and from every deletion, for the authorities.
   */
  Rpc.make("LockMaterial", {
    payload: { id: DecisionId, about: UserId },
    error: NothingToDecide,
  }),
  /** The newest first. `before` is the number of the last entry of the page before. */
  Rpc.make("ListLog", {
    payload: { before: Schema.NullOr(Schema.Int) },
    success: Schema.Array(LogEntry),
  }),
).middleware(ModeratorAuthentication) {}

/** Where the server answers these calls. */
export const MODERATION_PATH = "/moderation/rpc"

/**
 * The address under which the moderators' page passes calls on. No request from outside
 * can have it, so everyone has to come through the page and whatever stands before it.
 */
export const MODERATION_HOST = "moderation.invalid"
