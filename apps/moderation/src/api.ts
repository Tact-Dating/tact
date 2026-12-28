import { Unauthorized } from "@tact/api"
import {
  type KeptChat,
  type KeptProfile,
  type KnownPerson,
  MODERATION_PATH,
  ModerationRpcs,
  NoReport,
  NothingToDecide,
  type Queue,
  type WaitingDecision,
  type WhoLooks,
} from "@tact/api/moderation"
import { Cause, type Exit, Layer } from "effect"
import { FetchHttpClient } from "effect/http"
import { AtomRpc } from "effect/reactivity"
import { RpcClient, RpcSerialization } from "effect/rpc"

/** Cloudflare Access has signed the moderator in before the page loads, so there is no key here. */
export class Moderation extends AtomRpc.Service<Moderation>()("@tact/moderation/Moderation", {
  group: ModerationRpcs,
  protocol: RpcClient.layerProtocolHttp({ url: MODERATION_PATH }).pipe(
    Layer.provide([RpcSerialization.layerJson, FetchHttpClient.layer]),
  ),
}) {}

/** Ends the sign-in at Cloudflare Access. It answers this address itself, in front of the page. */
export const SIGN_OUT = "/cdn-cgi/access/logout"

export const QUEUE = "queue"
export const LOG = "log"
export const HELD = "held"
export const COMPARISON = "comparison"

export const queueAtom = Moderation.query("GetQueue", undefined, { reactivityKeys: [QUEUE] })

export const comparisonAtom = Moderation.query("CompareAi", undefined, {
  reactivityKeys: [COMPARISON],
})

/** What the server says about the work of the moment. Every page may need a part of it. */
export interface Desk {
  /** Who is signed in, by their email address. */
  readonly moderator: string
  readonly queue: Queue
  readonly decided: ReadonlyArray<WaitingDecision>
  readonly held: {
    readonly chats: ReadonlyArray<KeptChat>
    readonly profiles: ReadonlyArray<KeptProfile>
  }
  readonly people: ReadonlyArray<KnownPerson>
  readonly whoLooks: { readonly now: WhoLooks; readonly hasAi: boolean } | null
  readonly hasScores: boolean
}

export const isKeptOut = (cause: Cause.Cause<unknown>) =>
  Cause.squash(cause) instanceof Unauthorized

export const problemOf = (cause: Cause.Cause<unknown>) => {
  const error = Cause.squash(cause)
  if (error instanceof Unauthorized)
    return "You are not let in any more. Reload the page to sign in again."
  if (error instanceof NothingToDecide)
    return "There is nothing to decide here any more. Someone may have been faster."
  if (error instanceof NoReport)
    return "There is no report by or about this person, so pick another reason."
  return "The server can't be reached. Reload the page, you may have to sign in again."
}

export const problemIn = (exit: Exit.Exit<unknown, unknown>) =>
  exit._tag === "Failure" ? problemOf(exit.cause) : null
