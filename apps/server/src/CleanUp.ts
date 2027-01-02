import { Cause, Clock, Context, Duration, Effect, Exit, Layer, Schema } from "effect"
import { SqlClient } from "effect/sql"
import { Accounts } from "./accounts/Accounts.ts"
import { FaceChecks } from "./accounts/FaceChecks.ts"
import { ChatCopies } from "./chat/ChatCopies.ts"
import { ChatsOf } from "./chat/ChatsOf.ts"
import { Purse } from "./diamonds/Purse.ts"
import { AppErrors } from "./errors/AppErrors.ts"
import { Feeds } from "./feed/Feeds.ts"
import { Invites } from "./feed/Invites.ts"
import { Scores } from "./feed/Scores.ts"
import { Photos } from "./profiles/Photos.ts"
import { ProfileCopies } from "./profiles/ProfileCopies.ts"
import { MORE } from "./runAll.ts"
import { EmailedDeletions } from "./safety/EmailedDeletions.ts"
import { Moderation } from "./safety/Moderation.ts"

/** One failed hour can be bad luck, and the next one makes up for it. */
export const LATE_AFTER = Duration.hours(3)

/** How often in one run a job is done that always finds more. Cloudflare limits how much a run does. */
const ROUNDS = 5

const decodeRuns = Schema.decodeUnknownEffect(
  Schema.Array(
    Schema.Struct({
      all_done_at: Schema.Int,
      began_at: Schema.NullOr(Schema.Int),
      failed: Schema.NullOr(Schema.fromJsonString(Schema.Array(Schema.String))),
    }),
  ),
)

/** Deletes on time what the privacy policy says we delete later. */
export class CleanUp extends Context.Service<
  CleanUp,
  {
    /**
     * Every job, whatever happens to the others. One that takes only so many at once is done
     * again while it finds more. Dies if one of them did.
     */
    readonly run: Effect.Effect<void>
    /**
     * What went wrong, when for so long not everything has worked, or was too much, that someone should look
     * at it. Null while it is in time. Anyone can read this, so it only names the jobs.
     */
    readonly late: Effect.Effect<string | null>
  }
>()("@tact/server/CleanUp") {
  static readonly layer = Layer.effect(
    CleanUp,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      const accounts = yield* Accounts
      const faceChecks = yield* FaceChecks
      const moderation = yield* Moderation
      const chatsOf = yield* ChatsOf
      const chatCopies = yield* ChatCopies
      const profileCopies = yield* ProfileCopies
      const photos = yield* Photos
      const purse = yield* Purse
      const feeds = yield* Feeds
      const invites = yield* Invites
      const scores = yield* Scores
      const appErrors = yield* AppErrors
      const emailedDeletions = yield* EmailedDeletions

      return CleanUp.of({
        run: Effect.gen(function* () {
          const jobs = {
            accounts: accounts.cleanUp,
            faceChecks: faceChecks.cleanUp,
            moderation: moderation.cleanUp,
            chats: chatsOf.endLeftBehind,
            chatCopies: chatCopies.cleanUp,
            profileCopies: profileCopies.cleanUp,
            photos: photos.cleanUp,
            diamonds: purse.cleanUp,
            refunds: purse.askForRefunds,
            feeds: feeds.cleanUp,
            invites: invites.cleanUp,
            scores: scores.cleanUp,
            appErrors: appErrors.cleanUp,
            emailedDeletions: emailedDeletions.cleanUp,
          }
          yield* sql`
            UPDATE clean_up SET began_at = ${yield* Clock.currentTimeMillis}, failed = NULL`
          const failed = new Set<string>()
          const causes: Array<Cause.Reason<never>> = []
          let left = Object.entries<Effect.Effect<unknown>>(jobs)
          for (let round = 1; round <= ROUNDS && left.length > 0; round++) {
            const full: typeof left = []
            for (const [name, job] of left) {
              const answer = yield* Effect.exit(job)
              if (Exit.isFailure(answer)) {
                failed.add(name)
                causes.push(...answer.cause.reasons)
              } else if (answer.value === MORE) full.push([name, job])
            }
            left = full
            // After each round, because the next one may do more than Cloudflare allows.
            const notDone = [...failed, ...left.map(([name]) => `${name} (too much)`)]
            yield* notDone.length === 0
              ? sql`UPDATE clean_up SET failed = '[]', all_done_at = ${yield* Clock.currentTimeMillis}`
              : sql`UPDATE clean_up SET failed = ${JSON.stringify(notDone)}`
          }
          if (causes.length > 0) return yield* Effect.failCause(Cause.fromReasons(causes))
        }).pipe(Effect.orDie, Effect.withSpan("CleanUp.run")),
        late: Effect.gen(function* () {
          const [last] = yield* sql`SELECT all_done_at, began_at, failed FROM clean_up`.pipe(
            Effect.flatMap(decodeRuns),
          )
          const before = (yield* Clock.currentTimeMillis) - Duration.toMillis(LATE_AFTER)
          if (last !== undefined && last.all_done_at >= before) return null
          const { began_at: beganAt = null, failed = null } = last ?? {}
          if (beganAt === null) return "It never began."
          const at = `It last began at ${new Date(beganAt).toISOString()}`
          if (failed === null) return `${at} and didn't get to the end.`
          return failed.length > 0 ? `${at}. Not done: ${failed.join(", ")}.` : `${at}.`
        }).pipe(Effect.orDie, Effect.withSpan("CleanUp.late")),
      })
    }),
  )
}
