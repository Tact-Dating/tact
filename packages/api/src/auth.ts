import { Context, Schema } from "effect"
import { RpcMiddleware } from "effect/rpc"
import type { Person } from "./chat.ts"

export class Unauthorized extends Schema.TaggedError<Unauthorized>()("Unauthorized", {}) {}

/** The signed-in person making the request. */
export class CurrentUser extends Context.Service<CurrentUser, Person>()("@tact/api/CurrentUser") {}

export class Authentication extends RpcMiddleware.Service<
  Authentication,
  { provides: CurrentUser }
>()("@tact/api/Authentication", { error: Unauthorized }) {}

/**
 * A browser's WebSocket can't send an Authorization header, so the token travels
 * as a second subprotocol: `Sec-WebSocket-Protocol: tact.v1, <token>`.
 */
export const CHAT_SUBPROTOCOL = "tact.v1"

export const chatSocketPath = (chatId: string) => `/chats/${chatId}/live`
