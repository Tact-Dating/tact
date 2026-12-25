import type { UserId } from "@tact/api"
import type { LogEntry } from "@tact/api/moderation"
import { Clock, Effect } from "effect"
import type { SqlClient } from "effect/sql"

/** Writes into the log what a moderator did. */
export const writeDownWith = (sql: SqlClient.SqlClient) =>
  Effect.fnUntraced(function* (
    moderator: string,
    did: LogEntry["did"],
    about: UserId,
    outcome = "",
  ) {
    const now = yield* Clock.currentTimeMillis
    yield* sql`
      INSERT INTO moderation_log (at, moderator, did, about_id, outcome)
      VALUES (${now}, ${moderator}, ${did}, ${about}, ${outcome})`.pipe(Effect.orDie)
  })
