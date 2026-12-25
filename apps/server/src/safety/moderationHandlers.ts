import { CurrentModerator, ModerationRpcs } from "@tact/api/moderation"
import { Effect } from "effect"
import { PhotoCheck } from "../profiles/PhotoCheck.ts"
import { Moderation } from "./Moderation.ts"

export const ModerationHandlers = ModerationRpcs.toLayer(
  Effect.gen(function* () {
    const moderation = yield* Moderation
    const { byHand } = yield* PhotoCheck
    const as = <A, E>(work: (name: string) => Effect.Effect<A, E>) =>
      Effect.flatMap(CurrentModerator, ({ name }) => work(name))

    return {
      GetQueue: () =>
        as((moderator) =>
          Effect.all({
            moderator: Effect.succeed(moderator),
            queue: moderation.queue,
            byHand: byHand === null ? Effect.succeed(null) : byHand.get,
          }),
        ),
      SetByHand: (wanted) => (byHand === null ? Effect.void : byHand.set(wanted.byHand)),
      OpenCase: ({ about }) => as((by) => moderation.openCase(by, about)),
      DecideCase: (decision) => as((by) => moderation.decideCase(by, decision)),
      DecideAppeal: ({ id, reversed }) => as((by) => moderation.decideAppeal(by, id, reversed)),
      OpenPhoto: ({ id }) => as((by) => moderation.openPhoto(by, id)),
      DecidePhoto: (decision) => as((by) => moderation.decidePhoto(by, decision)),
      LockMaterial: ({ id, about }) => as((by) => moderation.lockMaterial(by, id, about)),
      ListLog: ({ before }) => moderation.log(before),
    }
  }),
)
