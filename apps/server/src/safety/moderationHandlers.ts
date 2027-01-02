import type { UserId } from "@tact/api"
import { CurrentModerator, HOLD_ASKED_AFTER, ModerationRpcs } from "@tact/api/moderation"
import { Clock, Duration, Effect } from "effect"
import { AppErrors } from "../errors/AppErrors.ts"
import { Feeds } from "../feed/Feeds.ts"
import { Scores } from "../feed/Scores.ts"
import { PhotoCheck } from "../profiles/PhotoCheck.ts"
import { Photos } from "../profiles/Photos.ts"
import { EmailedDeletions } from "./EmailedDeletions.ts"
import { KeptCopies } from "./KeptCopies.ts"
import { KnownPeople } from "./KnownPeople.ts"
import { LaterDecisions } from "./LaterDecisions.ts"
import { LockedPeople } from "./LockedPeople.ts"
import { Moderation } from "./Moderation.ts"

export const ModerationHandlers = ModerationRpcs.toLayer(
  Effect.gen(function* () {
    const moderation = yield* Moderation
    const kept = yield* KeptCopies
    const later = yield* LaterDecisions
    const emailedDeletions = yield* EmailedDeletions
    const locked = yield* LockedPeople
    const people = yield* KnownPeople
    const { standIn } = yield* PhotoCheck
    const photos = yield* Photos
    const feeds = yield* Feeds
    const scores = yield* Scores
    const appErrors = yield* AppErrors
    // Only a test server has a stand-in. Nobody should look up the score of a real person.
    const hasScores = standIn !== null
    const as = <A, E>(work: (name: string) => Effect.Effect<A, E>) =>
      Effect.flatMap(CurrentModerator, ({ name }) => work(name))

    /** Not what is locked. That stays until the police say so. */
    const heldTooLong = Effect.gen(function* () {
      const before = (yield* Clock.currentTimeMillis) - Duration.toMillis(HOLD_ASKED_AFTER)
      const { chats, profiles } = yield* kept.held
      const isOld = ({ held, locked }: (typeof chats)[number] | (typeof profiles)[number]) =>
        !locked && held !== null && held.since <= before
      return { chats: chats.filter(isOld), profiles: profiles.filter(isOld) }
    })

    return {
      GetQueue: () =>
        as(
          Effect.fnUntraced(function* (moderator) {
            // Usually the clock does this. But whoever looks should never see something overdue.
            yield* later.carryOut
            const queue = { ...(yield* moderation.queue), locked: yield* locked.waiting }
            const decided = yield* later.waiting
            const held = yield* heldTooLong
            const ids: ReadonlyArray<UserId> = [
              ...[...queue.locked, ...queue.cases, ...queue.missed, ...queue.appeals].map(
                ({ about }) => about,
              ),
              ...decided.map(({ about }) => about),
              ...held.chats.flatMap((chat) => chat.people),
              ...held.profiles.map(({ about }) => about),
            ]
            return {
              moderator,
              queue,
              decided,
              held,
              people: yield* people.among(ids),
              comparesAi: standIn !== null && standIn.ai !== null,
              hasScores,
            }
          }),
        ),
      CompareAi: Effect.fnUntraced(function* () {
        if (standIn === null || standIn.ai === null) return null
        const { apart, ...rest } = yield* standIn.opinions.results
        const withPaths = Effect.forEach(apart, ({ isThere, ...each }) =>
          Effect.map(
            isThere ? photos.pathFor(each, "moderator") : Effect.succeed(null),
            (path) => ({ ...each, path }),
          ),
        )
        return { ...rest, apart: yield* withPaths }
      }),
      ListScores: () => (hasScores ? scores.all : Effect.succeed([])),
      ExplainFeed: ({ whose }) => (hasScores ? feeds.explain(whose) : Effect.succeed([])),
      // Not in the log, because these are about nobody.
      ListAppErrors: () => appErrors.all,
      OpenCase: ({ about }) => as((by) => moderation.openCase(by, about)),
      DecideCase: ({ id, about, ...answer }) =>
        as((by) => later.decide(by, { id, about, answer: { _tag: "Case", ...answer } })),
      DecideMissed: ({ id, about, ...answer }) =>
        as((by) => later.decide(by, { id, about, answer: { _tag: "Missed", ...answer } })),
      DecideAppeal: ({ id, about, ...answer }) =>
        as((by) => later.decide(by, { id, about, answer: { _tag: "Appeal", ...answer } })),
      TakeBack: ({ id }) => as((by) => later.takeBack(by, id)),
      ForgetPhoto: ({ decision }) => as((by) => moderation.forgetPhoto(by, decision)),
      FindPeople: ({ who }) => as((by) => moderation.findPeople(by, who)),
      WriteDownAppeal: ({ id, note }) => as((by) => moderation.writeDownAppeal(by, id, note)),
      SendDeletionCode: ({ login, language }) =>
        as((by) => emailedDeletions.sendCode(by, login, language)),
      DeleteAccountFor: ({ login, code }) =>
        as((by) => emailedDeletions.deleteWith(by, login, code)),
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
      UnlockMaterial: ({ about }) => as((by) => locked.unlock(by, about)),
      ToldPolice: ({ about }) => as((by) => locked.told(by, about)),
      RemindLater: ({ about }) => locked.remindLater(about),
      FindKept: (search) => as((by) => kept.find(by, search)),
      OpenKeptChat: (which) => as((by) => kept.openChat(by, which)),
      OpenKeptProfile: (whose) => as((by) => kept.openProfile(by, whose)),
      HoldKept: (which) => as((by) => kept.hold(by, which)),
      ReleaseKept: (which) => as((by) => kept.release(by, which)),
      ListHeld: () => kept.held,
      ListLog: Effect.fnUntraced(function* ({ before, ...which }) {
        const entries = yield* moderation.log(before, which)
        const ids = [...new Set(entries.map(({ about }) => about))]
        return { entries, people: yield* people.among(ids) }
      }),
    }
  }),
)
