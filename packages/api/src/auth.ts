import { Context, Schema } from "effect"
import { RpcMiddleware } from "effect/rpc"
import type { Me } from "./account.ts"
import type { Person } from "./chat.ts"

export class Unauthorized extends Schema.TaggedError<Unauthorized>()("Unauthorized", {}) {}

/** Signed in, but a sign-up step is missing. */
export class SignUpUnfinished extends Schema.TaggedError<SignUpUnfinished>()(
  "SignUpUnfinished",
  {},
) {}

/** They finished sign-up, but took back the consent that Tact needs to work. */
export class ConsentWithdrawn extends Schema.TaggedError<ConsentWithdrawn>()(
  "ConsentWithdrawn",
  {},
) {}

/** A moderator closed this account. */
export class AccountClosed extends Schema.TaggedError<AccountClosed>()("AccountClosed", {}) {}

export interface Account {
  readonly me: Me
  readonly sessionId: string
}

/** The signed-in account, which may still be in the middle of sign-up. */
export class CurrentAccount extends Context.Service<CurrentAccount, Account>()(
  "@tact/api/CurrentAccount",
) {}

export class AccountAuthentication extends RpcMiddleware.Service<
  AccountAuthentication,
  { provides: CurrentAccount }
>()("@tact/api/AccountAuthentication", { error: Unauthorized }) {}

/** The signed-in person making the request. They finished sign-up and agree to matching. */
export class CurrentUser extends Context.Service<CurrentUser, Person>()("@tact/api/CurrentUser") {}

export class Authentication extends RpcMiddleware.Service<
  Authentication,
  { provides: CurrentUser }
>()("@tact/api/Authentication", {
  error: Schema.Union([Unauthorized, SignUpUnfinished, ConsentWithdrawn, AccountClosed]),
}) {}

/** This person has to pass the face check first, see faceCheck.ts. */
export class FaceCheckNeeded extends Schema.TaggedError<FaceCheckNeeded>()("FaceCheckNeeded", {}) {}

/** For everything that others notice, such as a like or a chat. */
export class CheckedAuthentication extends RpcMiddleware.Service<
  CheckedAuthentication,
  { provides: CurrentUser }
>()("@tact/api/CheckedAuthentication", {
  error: Schema.Union([
    Unauthorized,
    SignUpUnfinished,
    ConsentWithdrawn,
    AccountClosed,
    FaceCheckNeeded,
  ]),
}) {}

/**
 * A browser's WebSocket can't send an Authorization header, so the token travels
 * as a second subprotocol: `Sec-WebSocket-Protocol: tact.v1, <token>`.
 */
export const CHAT_SUBPROTOCOL = "tact.v1"

export const chatSocketPath = (chatId: string) => `/chats/${chatId}/live`
