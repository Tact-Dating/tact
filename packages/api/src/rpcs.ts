import { Schema } from "effect"
import { Rpc, RpcGroup } from "effect/rpc"
import { Authentication } from "./auth.ts"
import { ChatSummary } from "./chat.ts"

/** Calls the app makes to the server. Live chat runs over a WebSocket, see chat.ts. */
export class TactRpcs extends RpcGroup.make(
  Rpc.make("ListChats", { success: Schema.Array(ChatSummary) }),
).middleware(Authentication) {}
