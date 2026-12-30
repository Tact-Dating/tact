import { Effect, Schema } from "effect"
import { Rpc, RpcGroup } from "effect/rpc"
import {
  AccountError,
  Login,
  LoginKind,
  LoginProof,
  Matching,
  MatchingConsent,
  Me,
  OwnProof,
  PhoneProof,
  ProfileName,
  SignedIn,
} from "./account.ts"
import { AccountAuthentication, Authentication, CheckedAuthentication } from "./auth.ts"
import { BirthDate } from "./birthDate.ts"
import { Blur } from "./blur.ts"
import { ChatSummary, MessageId, MessageText } from "./chat.ts"
import { DateId } from "./dates.ts"
import { Diamonds, NoteRefused, Purchase, PurchaseRefused } from "./diamonds.ts"
import { FaceCheckExpired, FaceCheckResult, FaceCheckStart } from "./faceCheck.ts"
import { Feed, FeedPerson, Filters, Liked, LikeRefused, SeenBy } from "./feed.ts"
import { ChatId, DecisionId, ReportId, UserId } from "./ids.ts"
import { Invite, InviteCode, OpenedInvite } from "./invites.ts"
import { Language } from "./language.ts"
import { MissedAnswer } from "./missed.ts"
import { Notify, PushAddress } from "./notifications.ts"
import { PhoneNumber } from "./phone.ts"
import { MAX_PHOTOS, PhotoId } from "./photo.ts"
import { ComparingConsent, NewPhotoMatches } from "./photoMatches.ts"
import { FoundPlace, PlaceSearch } from "./places.ts"
import { MyProfile, ProfileChange, ProfileUnfinished } from "./profile.ts"
import {
  AppealNote,
  AppealReason,
  BlockedPerson,
  EndedChat,
  PhotoAppeal,
  ReportedPage,
  ReportNote,
  ReportReason,
  SafetyNews,
} from "./safety.ts"
import { Square } from "./square.ts"
import { NewCaptions } from "./video.ts"
import { WordLists } from "./wordLists.ts"

/** Calls that work without being signed in. */
class SignInRpcs extends RpcGroup.make(
  /** Texts a code to a number. It says nothing about whether the number has an account. */
  Rpc.make("SendCode", {
    payload: { phone: PhoneNumber, language: Language },
    error: AccountError,
  }),
  /** Opens the account of this login, or a new one. */
  Rpc.make("SignIn", { payload: { proof: LoginProof }, success: SignedIn, error: AccountError }),
) {}

/** Calls about the own account. They also work before sign-up is finished. */
class AccountRpcs extends RpcGroup.make(
  Rpc.make("GetMe", { success: Me }),
  /** Can be set once. Under 18, the account is deleted and the call fails. */
  Rpc.make("SetBirthDate", {
    payload: { birthDate: BirthDate },
    success: Me,
    error: AccountError,
  }),
  /**
   * Adds the number that every account needs. "taken" means that it has another account. The
   * code then works once more, for SwitchAccount.
   */
  Rpc.make("SetPhone", { payload: { proof: PhoneProof }, success: Me, error: AccountError }),
  /**
   * Opens the account that has this number instead. An unfinished one that asks is dropped,
   * and its Google or Apple login goes to the other one, if that has none of the same kind.
   */
  Rpc.make("SwitchAccount", {
    payload: { proof: PhoneProof },
    success: SignedIn,
    error: AccountError,
  }),
  Rpc.make("SetName", { payload: { name: ProfileName }, success: Me }),
  Rpc.make("SetMatching", { payload: { matching: Matching }, success: Me }),
  /** Begins a try of the face check, and ends the one before. */
  Rpc.make("StartFaceCheck", { success: FaceCheckStart }),
  /** Works at any time after signing in, and again when a moderator asks for it. */
  Rpc.make("PassFaceCheck", {
    payload: { result: FaceCheckResult },
    success: Me,
    error: FaceCheckExpired,
  }),
  /**
   * Remembers whose link they joined with. Only the first code counts, and only until the
   * profile is finished. It doesn't say whether there is such a code.
   */
  Rpc.make("UseInvite", { payload: { code: InviteCode } }),
  /** The newest words for what the phone alone looks for in chats. */
  Rpc.make("GetWordLists", { success: WordLists }),
  Rpc.make("SignOut"),
  /** Signs out every phone but the one that asks. */
  Rpc.make("SignOutOthers"),
  Rpc.make("GetDiamonds", { success: Diamonds }),

  /** What their phones show about new messages. */
  Rpc.make("GetNotify", { success: Notify }),
  Rpc.make("SetNotify", { payload: { notify: Notify }, success: Notify }),
  /** Where to tell this phone about them, until it signs out. */
  Rpc.make("SetPushAddress", { payload: { address: PushAddress } }),

  /** Hides the profile and stops the feed and chats, until they agree again. */
  Rpc.make("WithdrawConsent", { success: Me }),
  /**
   * Goes on where they left off. Once the answers are deleted it changes nothing,
   * and `next` asks for them. SetMatching then takes the new consent too.
   */
  Rpc.make("AgreeAgain", {
    payload: { consent: MatchingConsent },
    success: Me,
  }),
  /** Deletes the account for good. The app asks before, the server doesn't. */
  Rpc.make("DeleteAccount"),

  Rpc.make("ListLogins", { success: Schema.Array(Login) }),
  /** Texts a code to the account's own number, to confirm a change. */
  Rpc.make("SendOwnCode", { payload: { language: Language }, error: AccountError }),
  /** Every change below needs this first. It is good for one change. */
  Rpc.make("ConfirmItsMe", { payload: { proof: OwnProof }, error: AccountError }),
  /** Adds a login. A new phone number replaces the old one. */
  Rpc.make("ConnectLogin", { payload: { proof: LoginProof }, error: AccountError }),
  /** Not for the phone number: it can be replaced, but every account keeps one. */
  Rpc.make("DisconnectLogin", { payload: { kind: LoginKind }, error: AccountError }),

  /** Asks for another look at a decision. Only the first time counts. */
  Rpc.make("Appeal", {
    payload: { id: DecisionId, reason: AppealReason, note: AppealNote },
    success: Me,
  }),
  /** What happened on a date for which somebody waited in vain. The first answer counts. */
  Rpc.make("AnswerMissedDate", { payload: { id: DateId, answer: MissedAnswer } }),
  /** Decisions about the caller, and about whom they reported, until they are read. */
  Rpc.make("GetSafetyNews", { success: SafetyNews }),
  Rpc.make("ReadSafetyNews", {
    payload: { decisions: Schema.Array(DecisionId), answers: Schema.Array(ReportId) },
  }),
).middleware(AccountAuthentication) {}

/**
 * Calls about the own profile. Photos and the video are added in another way, see
 * photo.ts and video.ts. After that, the calls about photos are for the video too.
 */
class ProfileRpcs extends RpcGroup.make(
  Rpc.make("GetMyProfile", { success: MyProfile }),
  Rpc.make("SaveProfile", { payload: { change: ProfileChange }, success: MyProfile }),
  Rpc.make("RemovePhoto", { payload: { id: PhotoId }, success: MyProfile }),
  Rpc.make("MakeMainPhoto", { payload: { id: PhotoId }, success: MyProfile }),
  /** The first one is the main one. Photos that are not in the list come after it. */
  Rpc.make("OrderPhotos", {
    payload: { ids: Schema.Array(PhotoId).check(Schema.isMaxLength(MAX_PHOTOS)) },
    success: MyProfile,
  }),
  /** What people read while they watch the video. An empty list takes the captions away. */
  Rpc.make("CaptionVideo", {
    payload: { id: PhotoId, captions: NewCaptions },
    success: MyProfile,
  }),
  /** For a photo or video from before phones made these. One that is there stays. */
  Rpc.make("BlurPhoto", { payload: { id: PhotoId, blur: Blur }, success: MyProfile }),
  /** Asks for a person to look at a photo that was refused. */
  Rpc.make("AskAboutPhoto", { payload: { id: PhotoId }, success: MyProfile }),
  /** Asks for the last look at one that a person refused. It does nothing a second time. */
  Rpc.make("AppealPhoto", {
    payload: { id: PhotoId, note: PhotoAppeal },
    success: MyProfile,
  }),
  /** Only after this may their phone compare their photos with their face. */
  Rpc.make("AgreeToComparing", { payload: { consent: ComparingConsent }, success: MyProfile }),
  /** Takes that back and forgets the matches. */
  Rpc.make("StopComparing", { success: MyProfile }),
  /** After the last step. From then on others can see them. */
  Rpc.make("FinishProfile", { success: Me, error: ProfileUnfinished }),
).middleware(Authentication) {}

class ComparingRpcs extends RpcGroup.make(
  /** Begun with StartFaceCheck. Others then see how many photos match. */
  Rpc.make("SavePhotoMatches", {
    payload: { matches: NewPhotoMatches },
    success: MyProfile,
    error: FaceCheckExpired,
  }),
).middleware(CheckedAuthentication) {}

/** In so many chats. */
export const ARRIVED_AT_ONCE = 100

class ChatRpcs extends RpcGroup.make(
  Rpc.make("ListChats", { success: Schema.Array(ChatSummary) }),
  /** This phone knows about the messages up to these, although their chats are not open. */
  Rpc.make("MessagesArrived", {
    payload: {
      chats: Schema.Array(Schema.Struct({ id: ChatId, seq: Schema.Int })).check(
        Schema.isMaxLength(ARRIVED_AT_ONCE),
      ),
    },
  }),
).middleware(Authentication) {}

class PersonRpcs extends RpcGroup.make(
  /**
   * The profile of someone they have an open chat with, or who waits for an answer because
   * of a link, see InviteRpcs. Null for everyone else, and while the other person is hidden from everyone, for example without the consent.
   */
  Rpc.make("GetPerson", { payload: { id: UserId }, success: Schema.NullOr(FeedPerson) }),
).middleware(CheckedAuthentication) {}

/** Links to send to others, and whoever came with one. */
class InviteRpcs extends RpcGroup.make(
  /** The own link. The first call makes it, and a later one replaces a link that has ended. */
  Rpc.make("GetInvite", { success: Invite }),
  /** Switches the link off for good, or makes a new one. */
  Rpc.make("SetInvite", { payload: { on: Schema.Boolean }, success: Invite }),
  /** Whose link they came with, the newest one first. Null once they have answered, and while nobody can be shown. */
  Rpc.make("GetInviter", { success: Schema.NullOr(FeedPerson) }),
  /** Who came with the own link and says hello. `Like` answers them. */
  Rpc.make("ListInvited", { success: Schema.Array(FeedPerson) }),
  /** Not this one. They are not told. */
  Rpc.make("DismissInvited", { payload: { id: UserId } }),
).middleware(Authentication) {}

/** Calls about others, and about who sees whom. */
class FeedRpcs extends RpcGroup.make(
  Rpc.make("GetFeed", { success: Feed }),
  Rpc.make("SetFilters", { payload: { filters: Filters } }),
  /** They went on to the next person without a like. */
  Rpc.make("Skip", {
    payload: { ids: Schema.Array(UserId).check(Schema.isMaxLength(100)) },
  }),
  /** Null once they no longer share their location. */
  Rpc.make("SetSquare", { payload: { square: Schema.NullOr(Square) } }),
  Rpc.make("GetSeenBy", { success: SeenBy }),
  Rpc.make("SetSeenBy", { payload: { seenBy: SeenBy }, success: SeenBy }),
).middleware(Authentication) {}

class LikeRpcs extends RpcGroup.make(
  Rpc.make("Like", { payload: { id: UserId }, success: Liked, error: LikeRefused }),
  /** For someone who has an account. Whoever is still signing up uses `UseInvite`. */
  Rpc.make("OpenInvite", { payload: { code: InviteCode }, success: OpenedInvite }),
  /**
   * To whoever sent the link they came with. Either it counts as a like, or the other
   * person never learns of it. Returns the new chat when that person had liked them before.
   */
  Rpc.make("AnswerInviter", {
    payload: {
      /** Whom they saw. Older apps leave it out, and mean the newest one. */
      id: Schema.optionalKey(UserId),
      hello: Schema.Boolean,
    },
    success: Schema.NullOr(ChatSummary),
    error: LikeRefused,
  }),
  /**
   * Spends a diamond and opens a chat that starts with the note. Sent again with the
   * same id, it costs nothing more.
   */
  Rpc.make("SendNote", {
    payload: { id: MessageId, to: UserId, text: MessageText },
    success: Schema.Struct({
      chatId: ChatId,
      /** Null when it is over already, and from a server that doesn't send it yet. */
      chat: Schema.NullOr(ChatSummary).pipe(Schema.withDecodingDefaultKey(Effect.succeed(null))),
    }),
    error: NoteRefused,
  }),
).middleware(CheckedAuthentication) {}

/**
 * Places for the map. Null means that the search fails or that they asked too often. Then people
 * move the map or type a name.
 */
class PlaceRpcs extends RpcGroup.make(
  Rpc.make("FindPlaces", {
    payload: PlaceSearch.fields,
    success: Schema.NullOr(Schema.Array(FoundPlace)),
  }),
).middleware(CheckedAuthentication) {}

class DiamondRpcs extends RpcGroup.make(
  Rpc.make("BuyDiamonds", {
    payload: { purchase: Purchase },
    success: Diamonds,
    error: PurchaseRefused,
  }),
).middleware(Authentication) {}

/** Leaving someone for good. These also work without a face check. */
class SafetyRpcs extends RpcGroup.make(
  Rpc.make("ListBlocked", { success: Schema.Array(BlockedPerson) }),
  /** Ends the chat with this person, without a goodbye. */
  Rpc.make("Block", { payload: { id: UserId } }),
  Rpc.make("Unblock", { payload: { id: UserId } }),
  /** Whom they can still report although the chat is over. The last one first. */
  Rpc.make("ListEndedChats", { success: Schema.Array(EndedChat) }),
  /** Sends us a copy of the profile and the chat, and blocks the person. */
  Rpc.make("Report", {
    payload: {
      id: UserId,
      reason: ReportReason,
      note: ReportNote,
      /** Missing when they came from somewhere else than a profile. */
      page: Schema.optionalKey(ReportedPage),
    },
  }),
).middleware(Authentication) {}

/** Calls the app makes to the server. Live chat runs over a WebSocket, see chat.ts. */
export class TactRpcs extends SignInRpcs.merge(AccountRpcs)
  .merge(ProfileRpcs)
  .merge(ComparingRpcs)
  .merge(ChatRpcs)
  .merge(PersonRpcs)
  .merge(FeedRpcs)
  .merge(LikeRpcs)
  .merge(InviteRpcs)
  .merge(PlaceRpcs)
  .merge(DiamondRpcs)
  .merge(SafetyRpcs) {}
