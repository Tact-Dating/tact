import { ALL_CHATS_LIMITS } from "@tact/api"
import { Clock, Context, Duration, Effect, Layer, Schema } from "effect"
import { SqlClient } from "effect/sql"

/** Older messages count for no limit, so their times are deleted. */
const KEEP_FOR = Duration.days(1)
const RETRY_AFTER = Duration.minutes(1)

export class CounterHost extends Context.Service<
  CounterHost,
  {
    /** Runs `MessageCounter.onAlarm` at this time. */
    readonly setAlarm: (at: number) => Effect.Effect<void>
    /** Deletes everything this counter has stored. */
    readonly wipe: Effect.Effect<void>
  }
>()("@tact/server/CounterHost") {}

const decodeTimes = Schema.decodeUnknownEffect(Schema.Array(Schema.Struct({ sent_at: Schema.Int })))

/** When one person sent messages, in any chat. Not to whom, and not what. */
export class MessageCounter extends Context.Service<
  MessageCounter,
  {
    /** Counts one message. Above 0 it was not counted, and says how long to wait. */
    readonly count: Effect.Effect<number>
    readonly onAlarm: Effect.Effect<void>
  }
>()("@tact/server/MessageCounter") {
  static readonly layer = Layer.effect(
    MessageCounter,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      const host = yield* CounterHost

      const hasTable = sql`SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'sent'`.pipe(
        Effect.map((tables) => tables.length > 0),
      )
      const cleanLater = (now: number) => host.setAlarm(now + Duration.toMillis(KEEP_FOR))

      const count = Effect.gen(function* () {
        const now = yield* Clock.currentTimeMillis
        if (!(yield* hasTable)) {
          yield* cleanLater(now)
          yield* sql`CREATE TABLE IF NOT EXISTS sent (
            nth INTEGER PRIMARY KEY AUTOINCREMENT, sent_at INTEGER NOT NULL)`
        }
        let wait = 0
        for (const limit of ALL_CHATS_LIMITS) {
          // The oldest message that still counts when the limit is used up.
          const [oldest] = yield* sql`
            SELECT sent_at FROM sent
            WHERE nth = (SELECT MAX(nth) FROM sent) - ${limit.messages - 1}`.pipe(
            Effect.flatMap(decodeTimes),
          )
          if (oldest === undefined) continue
          wait = Math.max(wait, oldest.sent_at + Duration.toMillis(limit.within) - now)
        }
        if (wait > 0) return wait
        yield* sql`INSERT INTO sent (sent_at) VALUES (${now})`
        return 0
      }).pipe(Effect.orDie, Effect.withSpan("MessageCounter.count"))

      const onAlarm = Effect.gen(function* () {
        if (!(yield* hasTable)) return
        const now = yield* Clock.currentTimeMillis
        yield* sql`DELETE FROM sent WHERE sent_at <= ${now - Duration.toMillis(KEEP_FOR)}`
        const left = yield* sql`SELECT 1 FROM sent LIMIT 1`
        yield* left.length > 0 ? cleanLater(now) : host.wipe
      }).pipe(
        // Cloudflare tries again only a few times, and nothing else sets the alarm.
        Effect.catchCause((cause) =>
          Effect.gen(function* () {
            yield* Effect.logError("Counter alarm failed, trying again", cause)
            const now = yield* Clock.currentTimeMillis
            yield* host.setAlarm(now + Duration.toMillis(RETRY_AFTER))
          }),
        ),
        Effect.withSpan("MessageCounter.onAlarm"),
      )

      return MessageCounter.of({ count, onAlarm })
    }),
  )
}
