import { Clock, Context, Duration, Effect, Layer, Schema } from "effect"
import { SqlClient } from "effect/sql"
import { Accounts } from "./accounts/Accounts.ts"
import { ChatsOf } from "./chat/ChatsOf.ts"
import { Purse } from "./diamonds/Purse.ts"
import { Feeds } from "./feed/Feeds.ts"
import { Photos } from "./profiles/Photos.ts"
import { runAll } from "./runAll.ts"
import { Moderation } from "./safety/Moderation.ts"

/** One failed hour can be bad luck, and the next one makes up for it. */
export const LATE_AFTER = Duration.hours(3)

const decodeRuns = Schema.decodeUnknownEffect(
  Schema.Array(Schema.Struct({ all_done_at: Schema.Int })),
)

/** Deletes on time what the privacy policy says we delete later. */
export class CleanUp extends Context.Service<
  CleanUp,
  {
    /** Every job, whatever happens to the others. Dies if one of them did. */
    readonly run: Effect.Effect<void>
    /** For so long not everything has worked that someone should look at it. */
    readonly isLate: Effect.Effect<boolean>
  }
>()("@tact/server/CleanUp") {
  static readonly layer = Layer.effect(
    CleanUp,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      const accounts = yield* Accounts
      const moderation = yield* Moderation
      const chatsOf = yield* ChatsOf
      const photos = yield* Photos
      const purse = yield* Purse
      const feeds = yield* Feeds

      return CleanUp.of({
        run: Effect.gen(function* () {
          yield* runAll([
            accounts.cleanUp,
            moderation.cleanUp,
            chatsOf.endLeftBehind,
            photos.cleanUp,
            purse.cleanUp,
            feeds.cleanUp,
          ])
          yield* sql`UPDATE clean_up SET all_done_at = ${yield* Clock.currentTimeMillis}`
        }).pipe(Effect.orDie, Effect.withSpan("CleanUp.run")),
        isLate: Effect.gen(function* () {
          const [last] = yield* sql`SELECT all_done_at FROM clean_up`.pipe(
            Effect.flatMap(decodeRuns),
          )
          const before = (yield* Clock.currentTimeMillis) - Duration.toMillis(LATE_AFTER)
          return last === undefined || last.all_done_at < before
        }).pipe(Effect.orDie, Effect.withSpan("CleanUp.isLate")),
      })
    }),
  )
}
