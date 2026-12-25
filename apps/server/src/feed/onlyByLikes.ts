import type { UserId } from "@tact/api"
import type { SqlClient, Statement } from "effect/sql"

/**
 * Whether it takes two likes to reach this person again: they said goodbye, or never answered a
 * note. Otherwise a diamond would be a way around a no.
 */
export const onlyByLikes = (sql: SqlClient.SqlClient, me: UserId, other: Statement.Fragment) =>
  sql`EXISTS (SELECT 1 FROM ended_chats
    WHERE ended_chats.user_id = ${me} AND other_id = ${other} AND (was_left = 1 OR unanswered = 1))`
