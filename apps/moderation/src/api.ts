import { Unauthorized } from "@tact/api"
import { MODERATION_PATH, ModerationRpcs, NoReport, NothingToDecide } from "@tact/api/moderation"
import { Cause, type Exit, Layer } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http"
import { Atom, AtomRpc } from "effect/reactivity"
import { RpcClient, RpcSerialization } from "effect/rpc"

const KEY = "tact-moderator-key"
const current = Atom.keepAlive(Atom.make<string | null>(sessionStorage.getItem(KEY)))

/** The moderator's key. This tab forgets it when it is closed. */
export const keyAtom = Atom.writable(
  (get) => get(current),
  (ctx, key: string | null) => {
    if (key === null) sessionStorage.removeItem(KEY)
    else sessionStorage.setItem(KEY, key)
    ctx.set(current, key)
  },
)

export class Moderation extends AtomRpc.Service<Moderation>()("@tact/moderation/Moderation", {
  group: ModerationRpcs,
  protocol: (get) => {
    const key = get(keyAtom) ?? ""
    return RpcClient.layerProtocolHttp({
      url: MODERATION_PATH,
      transformClient: HttpClient.mapRequest(HttpClientRequest.bearerToken(key)),
    }).pipe(Layer.provide([RpcSerialization.layerJson, FetchHttpClient.layer]))
  },
}) {}

export const QUEUE = "queue"
export const LOG = "log"
export const HELD = "held"
export const COMPARISON = "comparison"

export const queueAtom = Moderation.query("GetQueue", undefined, { reactivityKeys: [QUEUE] })

export const isWrongKey = (cause: Cause.Cause<unknown>) =>
  Cause.squash(cause) instanceof Unauthorized

export const problemOf = (cause: Cause.Cause<unknown>) => {
  const error = Cause.squash(cause)
  if (error instanceof Unauthorized) return "Your key doesn't work any more. Sign in again."
  if (error instanceof NothingToDecide)
    return "Nothing to decide here. Someone may have been faster."
  if (error instanceof NoReport)
    return "There is no report by or about this person, so pick another reason."
  return "The server can't be reached. Try again."
}

export const problemIn = (exit: Exit.Exit<unknown, unknown>) =>
  exit._tag === "Failure" ? problemOf(exit.cause) : null
