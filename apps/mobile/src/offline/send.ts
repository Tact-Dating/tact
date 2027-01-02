import type { Liked, Me, MyProfile, Notify, SeenBy } from "@tact/api"
import { Effect } from "effect"
import { Reactivity } from "effect/reactivity"
import { BLOCKED_KEY, CHATS_KEY, FEED_KEY, INVITED_KEY, TactApi } from "../api.ts"
import { sayGoodbye } from "../chat/sayGoodbye.ts"
import { NEWS_KEY } from "../safety/newsAtoms.ts"
import { tokenAtom } from "../session.ts"
import type { Action } from "./actions.ts"

/** What the server answered, so that nobody has to ask it again. */
export interface Sent {
  readonly profile?: MyProfile
  readonly me?: Me
  readonly seenBy?: SeenBy
  readonly notify?: Notify
  readonly match?: Liked["match"]
}

const ABOUT_PEOPLE = [BLOCKED_KEY, CHATS_KEY, FEED_KEY]

const send = Effect.fnUntraced(function* (action: Action, token: string) {
  const client = yield* TactApi
  const profile = Effect.map((profile: MyProfile): Sent => ({ profile }))
  switch (action._tag) {
    case "SaveProfile": {
      const { change } = action
      const saved = client("SaveProfile", { change })
      // Who they are and want to meet also decides who is in the feed.
      const isAboutFeed = (change.sex ?? change.wantsToMeet) !== undefined
      return yield* profile(isAboutFeed ? Reactivity.mutation(saved, [FEED_KEY]) : saved)
    }
    case "SetName":
      return { me: yield* client("SetName", { name: action.name }) }
    case "RemovePhoto":
      return yield* profile(client("RemovePhoto", { id: action.id }))
    case "MakeMainPhoto":
      return yield* profile(client("MakeMainPhoto", { id: action.id }))
    case "OrderPhotos":
      return yield* profile(client("OrderPhotos", { ids: action.ids }))
    case "CaptionVideo":
      return yield* profile(client("CaptionVideo", { id: action.id, captions: action.captions }))
    case "AskAboutPhoto":
      return yield* profile(client("AskAboutPhoto", { id: action.id }))
    case "AppealPhoto":
      return yield* profile(client("AppealPhoto", { id: action.id, note: action.note }))
    case "SetSeenBy":
      return { seenBy: yield* client("SetSeenBy", { seenBy: action.seenBy }) }
    case "SetNotify":
      return { notify: yield* client("SetNotify", { notify: action.notify }) }
    case "Like": {
      const { match } = yield* client("Like", { id: action.id })
      if (match) yield* Reactivity.invalidate([CHATS_KEY, INVITED_KEY])
      return { match }
    }
    case "DismissInvited":
      yield* Reactivity.mutation(client("DismissInvited", { id: action.id }), [
        INVITED_KEY,
        FEED_KEY,
      ])
      return {}
    case "Block":
      yield* Reactivity.mutation(client("Block", { id: action.id }), ABOUT_PEOPLE)
      return {}
    case "Unblock":
      yield* Reactivity.mutation(client("Unblock", { id: action.id }), [BLOCKED_KEY, FEED_KEY])
      return {}
    case "Report": {
      const { _tag, ...payload } = action
      yield* Reactivity.mutation(client("Report", payload), ABOUT_PEOPLE)
      return {}
    }
    case "Goodbye": {
      const { _tag, chat, ...goodbye } = action
      yield* Reactivity.mutation(sayGoodbye(chat, goodbye, token), [CHATS_KEY])
      if (goodbye.warned && !goodbye.notSafe) {
        // The chat tells the database right after the goodbye. They should read here what follows.
        yield* Effect.sleep("2 seconds")
        yield* Reactivity.invalidate([NEWS_KEY])
      }
      return {}
    }
  }
})

export const sendAtom = TactApi.runtime.fn<Action>()(
  (action, get): Effect.Effect<Sent, unknown, TactApi | Reactivity.Reactivity> =>
    send(action, get(tokenAtom)),
)
