import { CurrentModerator, ModerationRpcs } from "@tact/api/moderation"
import { Effect } from "effect"
import { Feeds } from "../feed/Feeds.ts"
import { Scores } from "../feed/Scores.ts"
import { PhotoCheck } from "../profiles/PhotoCheck.ts"
import { Photos } from "../profiles/Photos.ts"
import { KeptCopies } from "./KeptCopies.ts"
import { MissedDates } from "./MissedDates.ts"
import { Moderation } from "./Moderation.ts"

export const ModerationHandlers = ModerationRpcs.toLayer(
  Effect.gen(function* () {
    const moderation = yield* Moderation
    const kept = yield* KeptCopies
    const missedDates = yield* MissedDates
    const { standIn } = yield* PhotoCheck
    const photos = yield* Photos
    const feeds = yield* Feeds
    const scores = yield* Scores
    // Only a test server has a stand-in. Nobody should look up the score of a real person.
    const hasScores = standIn !== null && scores.isOn
    const as = <A, E>(work: (name: string) => Effect.Effect<A, E>) =>
      Effect.flatMap(CurrentModerator, ({ name }) => work(name))

    return {
      GetQueue: () =>
        as((moderator) =>
          Effect.all({
            moderator: Effect.succeed(moderator),
            queue: moderation.queue,
            whoLooks:
              standIn === null
                ? Effect.succeed(null)
                : Effect.map(standIn.get, (now) => ({ now, hasAi: standIn.ai !== null })),
            hasScores: Effect.succeed(hasScores),
          }),
        ),
      SetWhoLooks: ({ who }) => (standIn === null ? Effect.void : standIn.set(who)),
      CompareAi: Effect.fnUntraced(function* () {
        if (standIn === null || standIn.ai === null) return null
        const { counts, apart } = yield* standIn.opinions.results
        const withPaths = Effect.forEach(apart, ({ isThere, ...each }) =>
          Effect.map(
            isThere ? photos.pathFor(each, "moderator") : Effect.succeed(null),
            (path) => ({ ...each, path }),
          ),
        )
        return { counts, apart: yield* withPaths }
      }),
      ListScores: () => (hasScores ? scores.all : Effect.succeed([])),
      ExplainFeed: ({ whose }) => (hasScores ? feeds.explain(whose) : Effect.succeed([])),
      OpenCase: ({ about }) => as((by) => moderation.openCase(by, about)),
      DecideCase: (decision) => as((by) => moderation.decideCase(by, decision)),
      DecideMissed: (decision) => as((by) => missedDates.decide(by, decision)),
      DecideAppeal: ({ id, reversed }) => as((by) => moderation.decideAppeal(by, id, reversed)),
      FindDecided: ({ login }) => as((by) => moderation.findDecided(by, login)),
      WriteDownAppeal: ({ id, note }) => as((by) => moderation.writeDownAppeal(by, id, note)),
      OpenPhoto: ({ id }) => as((by) => moderation.openPhoto(by, id)),
      DecidePhoto: (decision) =>
        as((by) =>
          Effect.andThen(
            moderation.decidePhoto(by, decision),
            standIn === null
              ? Effect.succeed(null)
              : standIn.opinions.compare(by, decision.id, decision.state),
          ),
        ),
      LockMaterial: ({ id, about }) => as((by) => moderation.lockMaterial(by, id, about)),
      FindKept: (search) => as((by) => kept.find(by, search)),
      OpenKeptChat: (which) => as((by) => kept.openChat(by, which)),
      OpenKeptProfile: (whose) => as((by) => kept.openProfile(by, whose)),
      HoldKept: (which) => as((by) => kept.hold(by, which)),
      ReleaseKept: (which) => as((by) => kept.release(by, which)),
      ListHeld: () => kept.held,
      ListLog: ({ before }) => moderation.log(before),
    }
  }),
)
