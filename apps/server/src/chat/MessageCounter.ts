import { ALL_CHATS_LIMITS, SEARCH_LIMITS } from "@tact/api"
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

/** The table for each. */
type Counted = "sent" | "searched"
const LIMITS = {
  sent: ALL_CHATS_LIMITS.map(({ messages, within }) => ({ most: messages, within })),
  searched: SEARCH_LIMITS.map(({ searches, within }) => ({ most: searches, within })),
} satisfies Record<Counted, unknown>

const decodeTimes = Schema.decodeUnknownEffect(Schema.Array(Schema.Struct({ sent_at: Schema.Int })))

/** When one person sent messages in any chat, or searched for places. Not to whom, and not what. */
export class MessageCounter extends Context.Service<
  MessageCounter,
  {
    /** Counts one message. Above 0 it was not counted, and says how long to wait. */
    readonly count: Effect.Effect<number>
    /** The same for a search for a place. */
    readonly countSearch: Effect.Effect<number>
    readonly onAlarm: Effect.Effect<void>
  }
>()("@tact/server/MessageCounter") {
  static readonly layer = Layer.effect(
    MessageCounter,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      const host = yield* CounterHost

      const hasTable = (name: Counted) =>
        sql`SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ${name}`.pipe(
          Effect.map((tables) => tables.length > 0),
        )
      const cleanLater = (now: number) => host.setAlarm(now + Duration.toMillis(KEEP_FOR))

      const countIn = Effect.fnUntraced(function* (name: Counted) {
        const now = yield* Clock.currentTimeMillis
        const table = sql(name)
        if (!(yield* hasTable(name))) {
          yield* cleanLater(now)
          yield* sql`CREATE TABLE IF NOT EXISTS ${table} (
            nth INTEGER PRIMARY KEY AUTOINCREMENT, sent_at INTEGER NOT NULL)`
        }
        let wait = 0
        for (const limit of LIMITS[name]) {
          // The oldest message that still counts when the limit is used up.
          const [oldest] = yield* sql`
            SELECT sent_at FROM ${table}
            WHERE nth = (SELECT MAX(nth) FROM ${table}) - ${limit.most - 1}`.pipe(
            Effect.flatMap(decodeTimes),
          )
          if (oldest === undefined) continue
          wait = Math.max(wait, oldest.sent_at + Duration.toMillis(limit.within) - now)
        }
        if (wait > 0) return wait
        yield* sql`INSERT INTO ${table} (sent_at) VALUES (${now})`
        return 0
      }, Effect.orDie)

      const onAlarm = Effect.gen(function* () {
        const now = yield* Clock.currentTimeMillis
        let hadAny = false
        let isEmpty = true
        for (const name of ["sent", "searched"] as const) {
          if (!(yield* hasTable(name))) continue
          hadAny = true
          const table = sql(name)
          yield* sql`DELETE FROM ${table} WHERE sent_at <= ${now - Duration.toMillis(KEEP_FOR)}`
          const left = yield* sql`SELECT 1 FROM ${table} LIMIT 1`
          if (left.length > 0) isEmpty = false
        }
        if (hadAny) yield* isEmpty ? host.wipe : cleanLater(now)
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

      return MessageCounter.of({
        count: countIn("sent").pipe(Effect.withSpan("MessageCounter.count")),
        countSearch: countIn("searched").pipe(Effect.withSpan("MessageCounter.countSearch")),
        onAlarm,
      })
    }),
  )
}
