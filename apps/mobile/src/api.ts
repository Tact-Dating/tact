import { TactRpcs } from "@tact/api"
import { Layer } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http"
import { type Atom, AtomRpc } from "effect/reactivity"
import { RpcClient, RpcSerialization } from "effect/rpc"
import { SERVER_URL } from "./server.ts"
import { tokenAtom } from "./session.ts"

/** Calls go out as the signed-in person. Signing in as someone else starts over. */
export const rpcProtocol = (get: Atom.AtomContext) => {
  const token = get(tokenAtom)
  return RpcClient.layerProtocolHttp({
    url: `${SERVER_URL}/rpc`,
    transformClient: HttpClient.mapRequest(HttpClientRequest.bearerToken(token)),
  }).pipe(Layer.provide([RpcSerialization.layerJson, FetchHttpClient.layer]))
}

export class TactApi extends AtomRpc.Service<TactApi>()("@tact/mobile/TactApi", {
  group: TactRpcs,
  protocol: rpcProtocol,
}) {}

export const CHATS_KEY = "chats"

export const chatsAtom = TactApi.query("ListChats", undefined, { reactivityKeys: [CHATS_KEY] })

export const PROFILE_KEY = "profile"

/** The own profile. The server lets nobody see it who has withdrawn their consent. */
export const profileAtom = TactApi.query("GetMyProfile", undefined, {
  reactivityKeys: [PROFILE_KEY],
})

export const LOGINS_KEY = "logins"

export const loginsAtom = TactApi.query("ListLogins", undefined, { reactivityKeys: [LOGINS_KEY] })
