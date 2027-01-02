/** Calls for the moderators' page. The app never makes them. */
import { Context, Duration, Schema } from "effect"
import { Rpc, RpcGroup, RpcMiddleware } from "effect/rpc"
import { AppError } from "./appErrors.ts"
import { Unauthorized } from "./auth.ts"
import { Message, MessageId, Person } from "./chat.ts"
import { ChatDate, DateId, DatePlan } from "./dates.ts"
import { FaceCheck } from "./faceCheck.ts"
import { ChatId, DecisionId, ReportId, UserId } from "./ids.ts"
import { Language } from "./language.ts"
import { MissedAnswer } from "./missed.ts"
import { PhoneCode } from "./phone.ts"
import { PhotoId, PhotoState } from "./photo.ts"
import { ProfileDetails } from "./profile.ts"
import {
  AppealNote,
  AppealReason,
  DecisionNote,
  DecisionRule,
  Measure,
  ReportedPage,
  ReportReason,
} from "./safety.ts"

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
  /** Set when a moderator refused it before. The next answer is the last one. */
  appeal: Schema.NullOr(
    Schema.Struct({
      refusedBy: Schema.String,
      /** Why its owner thinks that this was wrong. */
      note: Schema.String,
    }),
  ),
  /** Set when it was sent in a chat. It is gone when the chat ends, unless that is kept. */
  chat: Schema.NullOr(Schema.Struct({ endsAt: Schema.NullOr(Schema.Int) })),
})
export type WaitingPhoto = typeof WaitingPhoto.Type

/** Somebody missed a date again, or says that they were there although two people waited. */
export const WaitingMissed = Schema.Struct({
  about: UserId,
  dates: Schema.Int,
  since: Schema.Int,
})
export type WaitingMissed = typeof WaitingMissed.Type

/** So long can a moderator take back what they decided, and nobody has noticed anything. */
export const TAKE_BACK_WITHIN = Duration.minutes(5)

/** Whose material is locked, and nobody has said yet that the police know. */
export const LockedPerson = Schema.Struct({
  about: UserId,
  since: Schema.Int,
  /** Until then it can still turn out to be a mistake. Null for what was locked long ago. */
  canUnlockUntil: Schema.NullOr(Schema.Int),
})
export type LockedPerson = typeof LockedPerson.Type

/** What waits for a moderator, the most urgent first. */
export const Queue = Schema.Struct({
  locked: Schema.Array(LockedPerson),
  missed: Schema.Array(WaitingMissed),
  cases: Schema.Array(WaitingCase),
  appeals: Schema.Array(WaitingAppeal),
  photos: Schema.Array(WaitingPhoto),
})
export type Queue = typeof Queue.Type

/** What a moderator has decided, and the server does only when it can't be taken back any more. */
export const WaitingDecision = Schema.Struct({
  id: DecisionId,
  about: UserId,
  by: Schema.String,
  what: Schema.Literals(["case", "missed", "appeal"]),
  /** In the words of the log, like "closed" or "nothing". */
  outcome: Schema.String,
  decidedAt: Schema.Int,
  until: Schema.Int,
})
export type WaitingDecision = typeof WaitingDecision.Type

/** Somebody with a case. Moderators never read the name of anyone else here. */
export const KnownPerson = Schema.Struct({
  id: UserId,
  /** Empty when the account and the copies are gone. */
  name: Schema.String,
  /** The path of their first photo, if everybody can see it. */
  photo: Schema.NullOr(Schema.String),
})
export type KnownPerson = typeof KnownPerson.Type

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
  /** Null when the account is deleted and the copy of its profile can't be read. */
  age: Schema.NullOr(Schema.Int),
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
  rule: DecisionRule,
  note: Schema.String,
  decidedAt: Schema.Int,
  decidedBy: Schema.String,
  /** Whether an appeal that came by email can still be written down. */
  canAppeal: Schema.Boolean,
  /** Whether the same photo is refused when somebody adds it again. */
  isRemembered: Schema.Boolean,
  /** With "noDates": when the cancelled dates would have begun, the earliest first. */
  cancelled: Schema.Array(Schema.Int),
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

/** What follows when a missed date counts: a warning, or no messages for a day or a week. */
export const MissedStep = Schema.Literals(["warning", "day", "week"])
export type MissedStep = typeof MissedStep.Type

/** A date that somebody missed, as the other one says. Nothing of what they wrote. */
export const MissedFacts = Schema.Struct({
  date: DateId,
  startsAt: Schema.Int,
  place: Schema.String,
  /** Who waited. An id, so that several dates with one person can be noticed. Null without account. */
  saidBy: Schema.NullOr(UserId),
  /** When their phone was at the place, the first and the second time. */
  hereAt: Schema.Int,
  saidAt: Schema.Int,
  /** When the other one left the chat instead of coming. */
  leftAt: Schema.NullOr(Schema.Int),
  /** What the other one says. Null when they haven't answered. */
  answer: Schema.NullOr(MissedAnswer),
  answeredAt: Schema.NullOr(Schema.Int),
  /** Null while nobody has decided. */
  counts: Schema.NullOr(Schema.Boolean),
  /** Set when it waits for a moderator: what follows if it counts. */
  next: Schema.NullOr(MissedStep),
})
export type MissedFacts = typeof MissedFacts.Type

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
  /** The newest first. */
  missed: Schema.Array(MissedFacts),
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
    "decidedMissed",
    "searchedDecisions",
    "wroteDownAppeal",
    "tookBack",
    "lockedMaterial",
    "unlockedMaterial",
    "toldPolice",
    "searchedCopies",
    "openedChat",
    "heldChat",
    "releasedChat",
    "openedProfile",
    "heldProfile",
    "releasedProfile",
    "forgotPhoto",
    "sentDeletionCode",
    "deletedAccount",
  ]),
  about: UserId,
  /** What was decided, like "warning" or "refused", or why a kept chat was needed. Empty for
   * opening a case or a photo. */
  outcome: Schema.String,
})
export type LogEntry = typeof LogEntry.Type

export const LOG_PAGE = 100

/** Agreed: somebody asks again after so long whether a copy still has to be kept. */
export const HOLD_ASKED_AFTER = Duration.days(90)

/** Why someone may look at the kept copy of an ended chat. */
export const WhyKept = Schema.Literals(["report", "order", "danger"])
export type WhyKept = typeof WhyKept.Type

/** In the moderator's own words, like the number of a court's letter. Goes into the log. */
export const Because = Schema.Trim.check(Schema.isMinLength(5), Schema.isMaxLength(300))

/** There is no report by or about this person that would be a reason. */
export class NoReport extends Schema.TaggedError<NoReport>()("NoReport", {}) {}

const Kept = {
  /** Unless it is held. */
  deleteAt: Schema.Int,
  held: Schema.NullOr(
    Schema.Struct({ since: Schema.Int, by: Schema.String, because: Schema.String }),
  ),
  /** Belongs to material that is kept for the authorities. It doesn't open here. */
  locked: Schema.Boolean,
}

/** That there is a copy of an ended chat, but nothing of what was said. */
export const KeptChat = Schema.Struct({
  id: ChatId,
  people: Schema.Tuple([UserId, UserId]),
  endedAt: Schema.Int,
  ...Kept,
})
export type KeptChat = typeof KeptChat.Type

/** That there is a copy of the profile of a deleted account. */
export const KeptProfile = Schema.Struct({ about: UserId, ...Kept })
export type KeptProfile = typeof KeptProfile.Type

/** Never how they signed in. The privacy policy promises that moderators don't see that. */
export const OpenedKeptProfile = Schema.Struct({
  name: Schema.String,
  /** When the account was deleted. */
  age: Schema.Int,
  line: Schema.String,
  deletedAt: Schema.Int,
  files: Schema.Array(
    Schema.Struct({
      id: PhotoId,
      isVideo: Schema.Boolean,
      captions: Schema.Array(Schema.String),
      path: Schema.String,
    }),
  ),
})
export type OpenedKeptProfile = typeof OpenedKeptProfile.Type

export const OpenedKeptChat = Schema.Struct({
  people: Schema.Tuple([Person, Person]),
  dates: Schema.Array(CopiedDate),
  /** The newest ones, in the order they were sent. */
  messages: Schema.Array(
    Schema.Struct({
      id: MessageId,
      from: UserId,
      text: Schema.String,
      sentAt: Schema.Int,
      what: Schema.Literals(["text", "photo", "voice", "circle"]),
      words: Schema.NullOr(Schema.String),
      /** Null for a text, and for a file that nobody but its sender ever saw. */
      path: Schema.NullOr(Schema.String),
    }),
  ),
  /** There were more, and the older ones are not here. */
  hasOlder: Schema.Boolean,
})
export type OpenedKeptChat = typeof OpenedKeptChat.Type

/** What a moderator can decide about a photo or video. */
export const PersonVerdict = Schema.Literals(["shown", "blurred", "refused"])
export type PersonVerdict = typeof PersonVerdict.Type

export const AiOpinion = Schema.Struct({
  /** Its own words, like "ADULT FINE". */
  said: Schema.String,
  /** What happened then. "checking" means that it leaves it to a moderator. */
  verdict: Schema.Literals([...PersonVerdict.literals, "checking"]),
})
export type AiOpinion = typeof AiOpinion.Type

/** Too mild: it would have shown more than the moderator does. */
export const HowClose = Schema.Literals(["same", "tooMild", "tooStrict", "unsure"])
export type HowClose = typeof HowClose.Type

export const OPINIONS_SHOWN = 100

/** How well the AI judges, compared with moderators who look again without knowing its answer. */
export const AiComparison = Schema.Struct({
  counts: Schema.Struct({
    same: Schema.Int,
    tooMild: Schema.Int,
    tooStrict: Schema.Int,
    unsure: Schema.Int,
  }),
  /** Decided by the AI alone, and still on a profile. The newest first. */
  toCompare: Schema.Array(PhotoId),
  /** Where the two differ, or the AI couldn't tell. The worst first, then the newest. */
  apart: Schema.Array(
    Schema.Struct({
      id: PhotoId,
      isVideo: Schema.Boolean,
      ...AiOpinion.fields,
      how: HowClose,
      person: PersonVerdict,
      decidedBy: Schema.String,
      decidedAt: Schema.Int,
      /** Null when it came from a chat or is deleted. No copy is kept for this. */
      path: Schema.NullOr(Schema.String),
    }),
  ),
})
export type AiComparison = typeof AiComparison.Type

/** The points that someone's hidden score is made of. Those below 0 are taken away. */
export const ScoreParts = Schema.Struct({
  answers: Schema.Int,
  dates: Schema.Int,
  badges: Schema.Int,
  photos: Schema.Int,
  video: Schema.Int,
  line: Schema.Int,
  picks: Schema.Int,
  reports: Schema.Int,
  blocks: Schema.Int,
  likes: Schema.Int,
})
export type ScoreParts = typeof ScoreParts.Type

export const ScoredPerson = Schema.Struct({
  id: UserId,
  name: Schema.String,
  /** Without those for the last visit, which are added when the feed is made. */
  points: Schema.Int,
  parts: ScoreParts,
  /** What they lose in the order because many people wait for their answer already. */
  waiting: Schema.Int,
})
export type ScoredPerson = typeof ScoredPerson.Type

/** Someone who would come next in a feed, and why. */
export const RankedPerson = Schema.Struct({
  id: UserId,
  name: Schema.String,
  why: Schema.Literals(["new", "likedThem", "random", "best"]),
  /** They were skipped before, so they come after everyone else. */
  wasSkipped: Schema.Boolean,
  /** How well the two fit, up to 100. */
  fit: Schema.Int,
  /** With the points for the last visit, up to 100. */
  score: Schema.Int,
  waiting: Schema.Int,
  /** What the three make together. The higher, the earlier among the best. */
  rank: Schema.Number,
})
export type RankedPerson = typeof RankedPerson.Type

/** An error in the app, on all the days that it happened. */
export const SeenError = Schema.Struct({
  id: Schema.String,
  /** How often a phone reported it. One phone does that once each time that the app is opened. */
  times: Schema.Int,
  /** When those days began, in UTC. */
  first: Schema.Int,
  last: Schema.Int,
  /** As it came the last time. */
  error: AppError,
})
export type SeenError = typeof SeenError.Type

/** The phone number or email address that somebody says they sign in with. */
const TypedLogin = Schema.Trim.check(Schema.isMinLength(5), Schema.isMaxLength(320))

/** What became of a code that shows whose account it is. */
export const DeletionCode = Schema.Struct({
  /**
   * "texted" went to the phone. "email" has to be sent by hand, to exactly that address. Nobody
   * gets another one within minutes: "tooSoon".
   */
  result: Schema.Literals(["texted", "email", "nobody", "unreadable", "tooSoon", "notSent"]),
  /** Only for "email". */
  code: Schema.NullOr(PhoneCode),
})
export type DeletionCode = typeof DeletionCode.Type

/** A code is also "codeExpired" after too many wrong ones. */
export const DeletionAnswer = Schema.Literals(["deleted", "nobody", "wrongCode", "codeExpired"])
export type DeletionAnswer = typeof DeletionAnswer.Type

export class ModerationRpcs extends RpcGroup.make(
  Rpc.make("GetQueue", {
    success: Schema.Struct({
      moderator: Schema.String,
      queue: Queue,
      /** What can still be taken back. */
      decided: Schema.Array(WaitingDecision),
      /** Copies that were kept so long ago that somebody should ask if they are still needed. */
      held: Schema.Struct({
        chats: Schema.Array(KeptChat),
        profiles: Schema.Array(KeptProfile),
      }),
      /** Everyone with a case who is in one of these lists. */
      people: Schema.Array(KnownPerson),
      /** Whether `CompareAi` answers. Never on a server for real people. */
      comparesAi: Schema.Boolean,
      /** Whether the two calls about scores answer. Never on a server for real people. */
      hasScores: Schema.Boolean,
    }),
  }),
  /** Null on a server for real people, and without an AI. */
  Rpc.make("CompareAi", { success: Schema.NullOr(AiComparison) }),
  /** Everyone's hidden score. Empty on a server for real people. */
  Rpc.make("ListScores", { success: Schema.Array(ScoredPerson) }),
  /** Who would come next in someone's feed, if it was picked now. Chance decides anew each time. */
  Rpc.make("ExplainFeed", {
    payload: { whose: UserId },
    success: Schema.Array(RankedPerson),
  }),
  /** What went wrong in the app on the phones of people who let us know. */
  Rpc.make("ListAppErrors", { success: Schema.Array(SeenError) }),
  /** Only for someone with a report or a decision. Opening it is written into the log. */
  Rpc.make("OpenCase", {
    payload: { about: UserId },
    success: Case,
    error: NothingToDecide,
  }),
  /**
   * Closes these reports. Null as the measure means that nothing was wrong. Like the next two, it
   * can be taken back for `TAKE_BACK_WITHIN`, and nobody hears of it before.
   */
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
  /** Whether a missed date counts. What follows depends on the ones before it. */
  Rpc.make("DecideMissed", {
    payload: { id: DecisionId, about: UserId, date: DateId, counts: Schema.Boolean },
    error: NothingToDecide,
  }),
  Rpc.make("DecideAppeal", {
    payload: { id: DecisionId, about: UserId, decision: DecisionId, reversed: Schema.Boolean },
    error: NothingToDecide,
  }),
  /** Only for one of `decided`. */
  Rpc.make("TakeBack", { payload: { id: DecisionId }, error: NothingToDecide }),
  /**
   * Deletes what a photo looked like that was taken down, because it was mixed up with another one
   * or somebody objects to us keeping it. The decision stays.
   */
  Rpc.make("ForgetPhoto", { payload: { decision: DecisionId }, error: NothingToDecide }),
  /**
   * By the phone number or email address they sign in with, or by an id. Only people with a case.
   * Whoever is found is written into the log.
   */
  Rpc.make("FindPeople", {
    payload: { who: Schema.Trim.check(Schema.isMinLength(5), Schema.isMaxLength(320)) },
    success: Schema.Array(KnownPerson),
  }),
  /**
   * Somebody asks by email to delete their account. Anyone can claim that, so a code goes to what
   * the account signs in with, and only whoever sends it back is its owner.
   */
  Rpc.make("SendDeletionCode", {
    payload: { login: TypedLogin, language: Language },
    success: DeletionCode,
  }),
  /** Deletes the account at once, like its owner would in the app. Nobody can get it back. */
  Rpc.make("DeleteAccountFor", {
    payload: { login: TypedLogin, code: PhoneCode },
    success: DeletionAnswer,
  }),
  /** For whoever can't appeal in the app, like after deleting the account. */
  Rpc.make("WriteDownAppeal", {
    payload: { id: DecisionId, note: AppealNote },
    error: NothingToDecide,
  }),
  /** Only one that waits. Opening it is written into the log. */
  Rpc.make("OpenPhoto", {
    payload: { id: PhotoId },
    success: Schema.Struct({ about: UserId, file: ShownFile, isInChat: Schema.Boolean }),
    error: NothingToDecide,
  }),
  /** Answers with what the AI thought, if a test server asked it only for that. */
  Rpc.make("DecidePhoto", {
    payload: {
      decision: DecisionId,
      id: PhotoId,
      state: PersonVerdict,
      rule: ReportReason,
      note: DecisionNote,
    },
    success: Schema.NullOr(AiOpinion),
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
  /** Within `TAKE_BACK_WITHIN`, and before the police know. */
  Rpc.make("UnlockMaterial", { payload: { about: UserId }, error: NothingToDecide }),
  /** The moderator has reported it to the police. */
  Rpc.make("ToldPolice", { payload: { about: UserId }, error: NothingToDecide }),
  /** Puts it back on top of the list in an hour. */
  Rpc.make("RemindLater", { payload: { about: UserId }, error: NothingToDecide }),
  /**
   * The kept copies of someone's ended chats and deleted profile, by their phone number, email
   * address or id. Several people when a login had more than one account. Written into the log.
   */
  Rpc.make("FindKept", {
    payload: {
      who: Schema.Trim.check(Schema.isMinLength(5), Schema.isMaxLength(320)),
      why: WhyKept,
      because: Because,
    },
    success: Schema.Array(
      Schema.Struct({
        about: UserId,
        /** Null while the account is there, or without a copy. */
        profile: Schema.NullOr(KeptProfile),
        chats: Schema.Array(KeptChat),
      }),
    ),
    error: NoReport,
  }),
  /** Every opening is written into the log. */
  Rpc.make("OpenKeptChat", {
    payload: { id: ChatId, about: UserId, why: WhyKept, because: Because },
    success: OpenedKeptChat,
    error: Schema.Union([NothingToDecide, NoReport]),
  }),
  Rpc.make("OpenKeptProfile", {
    payload: { about: UserId, why: WhyKept, because: Because },
    success: OpenedKeptProfile,
    error: Schema.Union([NothingToDecide, NoReport]),
  }),
  /**
   * Nothing deletes it until it is released. Again, it counts as looked at again. Without a chat it
   * is about the profile.
   */
  Rpc.make("HoldKept", {
    payload: { chat: Schema.NullOr(ChatId), about: UserId, because: Because },
    error: NothingToDecide,
  }),
  Rpc.make("ReleaseKept", {
    payload: { chat: Schema.NullOr(ChatId), about: UserId, because: Because },
    error: NothingToDecide,
  }),
  /** All that are held, the one that nobody looked at for the longest time first. */
  Rpc.make("ListHeld", {
    success: Schema.Struct({ chats: Schema.Array(KeptChat), profiles: Schema.Array(KeptProfile) }),
  }),
  /** The newest first. `before` is the number of the last entry of the page before. */
  Rpc.make("ListLog", {
    payload: {
      before: Schema.NullOr(Schema.Int),
      /** Letters of a name, or of a reason like the number of a letter. Empty for all. */
      words: Schema.String.check(Schema.isMaxLength(100)),
      /** Also when somebody only opened a case or a photo. */
      opened: Schema.Boolean,
    },
    success: Schema.Struct({
      entries: Schema.Array(LogEntry),
      people: Schema.Array(KnownPerson),
    }),
  }),
).middleware(ModeratorAuthentication) {}

/** Where the server answers these calls. */
export const MODERATION_PATH = "/moderation/rpc"

/**
 * The address under which the moderators' page passes calls on. No request from outside
 * can have it, so everyone has to come through the page and whatever stands before it.
 */
export const MODERATION_HOST = "moderation.invalid"
