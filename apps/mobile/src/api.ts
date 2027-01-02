import {
  APP_LEVEL,
  APP_LEVEL_HEADER,
  type ChatSummary,
  type Silence,
  TactRpcs,
  UPDATE_NEEDED,
  type UserId,
} from "@tact/api"
import { Effect, Fiber, Layer, Option } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http"
import { AsyncResult, Atom, AtomRpc } from "effect/reactivity"
import { RpcClient, RpcSerialization } from "effect/rpc"
import { makeAhead } from "./ahead.ts"
import { invitedChange, profileChange } from "./offline/actions.ts"
import { watch } from "./offline/watch.ts"
import { SERVER_URL } from "./server.ts"
import { tokenAtom } from "./session.ts"

/** This app is too old for the server. Only a new version helps, so it stays that way. */
export const updateNeededAtom = Atom.keepAlive(Atom.make(false))

/** Calls go out as the signed-in person. Signing in as someone else starts over. */
export const rpcProtocol = (get: Atom.AtomContext) => {
  const token = get(tokenAtom)
  return RpcClient.layerProtocolHttp({
    url: `${SERVER_URL}/rpc`,
    transformClient: (client) =>
      client.pipe(
        HttpClient.mapRequest((request) =>
          request.pipe(
            HttpClientRequest.bearerToken(token),
            HttpClientRequest.setHeader(APP_LEVEL_HEADER, String(APP_LEVEL)),
          ),
        ),
        HttpClient.tap(({ status }) =>
          Effect.sync(() => {
            if (status === UPDATE_NEEDED) get.set(updateNeededAtom, true)
            if (status < 500) watch.works()
            else watch.trouble()
          }),
        ),
        HttpClient.tapError(() => Effect.sync(watch.trouble)),
        HttpClient.transformResponse(noticeSilence),
      ),
    // What screens ask for at the same moment travels together, like when the app opens.
    batch: { window: "10 millis" },
  }).pipe(Layer.provide([RpcSerialization.layerJson, FetchHttpClient.layer]))
}

/** A network can swallow a call without an answer. Then the app looks, and the call goes on. */
const ANSWERS_WITHIN = "8 seconds"

const noticeSilence = <A, E, R>(call: Effect.Effect<A, E, R>) =>
  Effect.gen(function* () {
    const silent = Effect.sleep(ANSWERS_WITHIN).pipe(Effect.andThen(Effect.sync(watch.trouble)))
    const waiting = yield* Effect.forkChild(silent)
    return yield* call.pipe(Effect.ensuring(Fiber.interrupt(waiting)))
  })

export class TactApi extends AtomRpc.Service<TactApi>()("@tact/mobile/TactApi", {
  group: TactRpcs,
  protocol: rpcProtocol,
}) {}

export const CHATS_KEY = "chats"

export const chatsAtom = TactApi.query("ListChats", undefined, { reactivityKeys: [CHATS_KEY] })

/**
 * Chats that began on this phone and may not be in the list yet, so that they open with
 * the name and the photo. `KeepLoaded` forgets them when the person signs out.
 */
export const startedChatsAtom = Atom.make<ReadonlyArray<StartedChat>>([])

export interface StartedChat extends ChatSummary {
  /** After a note only the other person can write. */
  readonly silence: Silence | null
}

/** The profile of someone they have a chat with. */
export const personAtom = Atom.family((id: UserId) =>
  TactApi.query("GetPerson", { id }, { reactivityKeys: [CHATS_KEY] }),
)

export const FEED_KEY = "feed"

/** The people of today. Asking for them also tells the server that someone is here. */
export const feedAtom = TactApi.query("GetFeed", undefined, { reactivityKeys: [FEED_KEY] })

export const SEEN_BY_KEY = "seenBy"

export const seenByAhead = makeAhead(
  TactApi.query("GetSeenBy", undefined, { reactivityKeys: [SEEN_BY_KEY] }),
  (action) => (action._tag === "SetSeenBy" ? () => action.seenBy : null),
)
export const seenByAtom = seenByAhead.shown

export const NOTIFY_KEY = "notify"

/** What the phone shows about new messages. */
export const notifyAhead = makeAhead(
  TactApi.query("GetNotify", undefined, { reactivityKeys: [NOTIFY_KEY] }),
  (action) => (action._tag === "SetNotify" ? () => action.notify : null),
)
export const notifyAtom = notifyAhead.shown

export const PROFILE_KEY = "profile"

/** The own profile. The server lets nobody see it who has withdrawn their consent. */
export const profileAhead = makeAhead(
  TactApi.query("GetMyProfile", undefined, { reactivityKeys: [PROFILE_KEY] }),
  profileChange,
)
export const profileAtom = profileAhead.shown
/** The same without its loading. Undefined until it is known. */
export const myProfileAtom = Atom.map(profileAtom, (result) =>
  Option.getOrUndefined(AsyncResult.value(result)),
)

export const DIAMONDS_KEY = "diamonds"

/** How many diamonds someone has, and whether they can buy more. */
export const diamondsAtom = TactApi.query("GetDiamonds", undefined, {
  reactivityKeys: [DIAMONDS_KEY],
})

export const BLOCKED_KEY = "blocked"

export const blockedAhead = makeAhead(
  TactApi.query("ListBlocked", undefined, { reactivityKeys: [BLOCKED_KEY] }),
  (action) =>
    action._tag === "Unblock" ? (all) => all.filter(({ id }) => id !== action.id) : null,
)
export const blockedAtom = blockedAhead.shown

/** Whom they can still report. A chat can end at any time, so a screen asks again. */
export const endedChatsAtom = TactApi.query("ListEndedChats", undefined, {
  reactivityKeys: [BLOCKED_KEY, CHATS_KEY],
})

export const LOGINS_KEY = "logins"

export const loginsAtom = TactApi.query("ListLogins", undefined, { reactivityKeys: [LOGINS_KEY] })

export const INVITE_KEY = "invite"

/** The own link for people who are not in Tact yet. */
export const inviteAhead = makeAhead(
  TactApi.query("GetInvite", undefined, { reactivityKeys: [INVITE_KEY] }),
  () => null,
)
export const inviteAtom = inviteAhead.shown

export const INVITED_KEY = "invited"

/** Whose link they joined with, until they have answered. */
export const inviterAtom = TactApi.query("GetInviter", undefined, {
  reactivityKeys: [INVITED_KEY, BLOCKED_KEY],
})

/** Who joined with the own link and waits for an answer. */
export const invitedAhead = makeAhead(
  TactApi.query("ListInvited", undefined, { reactivityKeys: [INVITED_KEY, BLOCKED_KEY] }),
  invitedChange,
)
export const invitedAtom = invitedAhead.shown
