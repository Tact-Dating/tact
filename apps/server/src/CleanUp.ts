import { Clock, Context, Duration, Effect, Layer, Schema } from "effect"
import { SqlClient } from "effect/sql"
import { Accounts } from "./accounts/Accounts.ts"
import { ChatCopies } from "./chat/ChatCopies.ts"
import { ChatsOf } from "./chat/ChatsOf.ts"
import { Purse } from "./diamonds/Purse.ts"
import { Feeds } from "./feed/Feeds.ts"
import { Invites } from "./feed/Invites.ts"
import { Photos } from "./profiles/Photos.ts"
import { ProfileCopies } from "./profiles/ProfileCopies.ts"
import { runAll } from "./runAll.ts"
import { Moderation } from "./safety/Moderation.ts"

/** One failed hour can be bad luck, and the next one makes up for it. */
export const LATE_AFTER = Duration.hours(3)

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
    /** Every job, whatever happens to the others. Dies if one of them did. */
    readonly run: Effect.Effect<void>
    /**
     * What went wrong, when for so long not everything has worked that someone should look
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
      const moderation = yield* Moderation
      const chatsOf = yield* ChatsOf
      const chatCopies = yield* ChatCopies
      const profileCopies = yield* ProfileCopies
      const photos = yield* Photos
      const purse = yield* Purse
      const feeds = yield* Feeds
      const invites = yield* Invites

      return CleanUp.of({
        run: Effect.gen(function* () {
          const jobs = {
            accounts: accounts.cleanUp,
            moderation: moderation.cleanUp,
            chats: chatsOf.endLeftBehind,
            chatCopies: chatCopies.cleanUp,
            profileCopies: profileCopies.cleanUp,
            photos: photos.cleanUp,
            diamonds: purse.cleanUp,
            feeds: feeds.cleanUp,
            invites: invites.cleanUp,
          }
          yield* sql`
            UPDATE clean_up SET began_at = ${yield* Clock.currentTimeMillis}, failed = NULL`
          const failed: Array<string> = []
          const worked = yield* runAll(
            Object.entries(jobs).map(([name, job]) =>
              Effect.onError(job, () => Effect.sync(() => void failed.push(name))),
            ),
          ).pipe(Effect.exit)
          const now = yield* Clock.currentTimeMillis
          yield* failed.length === 0
            ? sql`UPDATE clean_up SET failed = '[]', all_done_at = ${now}`
            : sql`UPDATE clean_up SET failed = ${JSON.stringify(failed)}`
          yield* worked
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
          return failed.length > 0 ? `${at}. Failed: ${failed.join(", ")}.` : `${at}.`
        }).pipe(Effect.orDie, Effect.withSpan("CleanUp.late")),
      })
    }),
  )
}
