import { Schema } from "effect"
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
  ProfileName,
  SignedIn,
} from "./account.ts"
import { AccountAuthentication, Authentication } from "./auth.ts"
import { BirthDate } from "./birthDate.ts"
import { ChatSummary } from "./chat.ts"
import { FaceCheckResult } from "./faceCheck.ts"
import { Language } from "./language.ts"
import { PhoneNumber } from "./phone.ts"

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
  Rpc.make("SetName", { payload: { name: ProfileName }, success: Me }),
  Rpc.make("SetMatching", { payload: { matching: Matching }, success: Me }),
  /** Works at any time after signing in, and again when a moderator asks for it. */
  Rpc.make("PassFaceCheck", { payload: { result: FaceCheckResult }, success: Me }),
  Rpc.make("SignOut"),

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
  Rpc.make("DisconnectLogin", { payload: { kind: LoginKind }, error: AccountError }),
).middleware(AccountAuthentication) {}

class ChatRpcs extends RpcGroup.make(
  Rpc.make("ListChats", { success: Schema.Array(ChatSummary) }),
).middleware(Authentication) {}

/** Calls the app makes to the server. Live chat runs over a WebSocket, see chat.ts. */
export class TactRpcs extends SignInRpcs.merge(AccountRpcs).merge(ChatRpcs) {}
