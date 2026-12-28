import type { DecisionId, UserId } from "@tact/api"
import { Effect } from "effect"
import type { SqlClient } from "effect/sql"
import type { Accounts } from "../accounts/Accounts.ts"
import type { Logins } from "../accounts/Logins.ts"

/** Gives an account back that this decision closed. If it is deleted, only its logins. */
export const openAgainWith = (
  sql: SqlClient.SqlClient,
  accounts: Accounts["Service"],
  logins: Logins["Service"],
) =>
  Effect.fnUntraced(function* (about: UserId, id: DecisionId) {
    const account = yield* sql`SELECT 1 FROM profiles WHERE user_id = ${about}`
    if (account.length > 0) return yield* accounts.reopen(about, id)
    const others = yield* sql`
      SELECT 1 FROM decisions WHERE about_id = ${about} AND id <> ${id}
        AND measure = 'closed' AND reversed IS NOT 1`
    if (others.length === 0) yield* logins.unban(about)
  }, Effect.orDie)
