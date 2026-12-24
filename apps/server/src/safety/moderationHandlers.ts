import { CurrentModerator, ModerationRpcs } from "@tact/api/moderation"
import { Effect } from "effect"
import { Moderation } from "./Moderation.ts"

export const ModerationHandlers = ModerationRpcs.toLayer(
  Effect.gen(function* () {
    const moderation = yield* Moderation
    const as = <A, E>(work: (name: string) => Effect.Effect<A, E>) =>
      Effect.flatMap(CurrentModerator, ({ name }) => work(name))

    return {
      GetQueue: () =>
        as((moderator) => Effect.map(moderation.queue, (queue) => ({ moderator, queue }))),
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
