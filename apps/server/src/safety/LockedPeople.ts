import { DecisionId, UserId } from "@tact/api"
import { type LockedPerson, NothingToDecide, TAKE_BACK_WITHIN } from "@tact/api/moderation"
import { Clock, Context, Duration, Effect, Layer, Schema } from "effect"
import { SqlClient } from "effect/sql"
import { Accounts } from "../accounts/Accounts.ts"
import { Logins } from "../accounts/Logins.ts"
import { ChatsOf } from "../chat/ChatsOf.ts"
import { HELD_BY_LOCK } from "./Moderation.ts"
import { openAgainWith } from "./openAgain.ts"
import { writeDownWith } from "./writeDown.ts"

const REMIND_AFTER = Duration.hours(1)

const decodeRows = Schema.decodeUnknownEffect(
  Schema.Array(
    Schema.Struct({
      about_id: UserId,
      decision_id: Schema.NullOr(DecisionId),
      locked_at: Schema.Int,
    }),
  ),
)

/** What comes after material was locked for the police. */
export class LockedPeople extends Context.Service<
  LockedPeople,
  {
    /** Whom nobody has told the police about yet, without those that come back later. */
    readonly waiting: Effect.Effect<ReadonlyArray<LockedPerson>>
    readonly told: (by: string, about: UserId) => Effect.Effect<void, NothingToDecide>
    readonly remindLater: (about: UserId) => Effect.Effect<void, NothingToDecide>
    /**
     * It was a mistake. Only within minutes. Everything is as before, except that chats which
     * ended with the account don't come back.
     */
    readonly unlock: (by: string, about: UserId) => Effect.Effect<void, NothingToDecide>
  }
>()("@tact/server/LockedPeople") {
  static readonly layer = Layer.effect(
    LockedPeople,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      const chatsOf = yield* ChatsOf
      const openAgain = openAgainWith(sql, yield* Accounts, yield* Logins)
      const writeDown = writeDownWith(sql)

      return LockedPeople.of({
        waiting: Effect.gen(function* () {
          const now = yield* Clock.currentTimeMillis
          const rows = yield* sql`
            SELECT about_id, decision_id, locked_at FROM locked_people
            WHERE reported_at IS NULL AND (remind_at IS NULL OR remind_at <= ${now})
            ORDER BY locked_at`.pipe(Effect.flatMap(decodeRows))
          return rows.map(({ about_id: about, decision_id: decision, locked_at: since }) => ({
            about,
            since,
            canUnlockUntil: decision && since + Duration.toMillis(TAKE_BACK_WITHIN),
          }))
        }).pipe(Effect.orDie, Effect.withSpan("LockedPeople.waiting")),
        told: Effect.fn("LockedPeople.told")(function* (by, about) {
          const told = yield* sql`
            UPDATE locked_people SET reported_at = ${yield* Clock.currentTimeMillis}
            WHERE about_id = ${about} AND reported_at IS NULL RETURNING about_id`.pipe(Effect.orDie)
          if (told.length === 0) return yield* new NothingToDecide()
          yield* writeDown(by, "toldPolice", about)
        }),
        remindLater: Effect.fn("LockedPeople.remindLater")(function* (about) {
          const at = (yield* Clock.currentTimeMillis) + Duration.toMillis(REMIND_AFTER)
          const moved = yield* sql`
            UPDATE locked_people SET remind_at = ${at}
            WHERE about_id = ${about} AND reported_at IS NULL RETURNING about_id`.pipe(Effect.orDie)
          if (moved.length === 0) return yield* new NothingToDecide()
        }),
        unlock: Effect.fn("LockedPeople.unlock")(function* (by, about) {
          const now = yield* Clock.currentTimeMillis
          const [row] = yield* sql`
            SELECT about_id, decision_id, locked_at FROM locked_people
            WHERE about_id = ${about} AND reported_at IS NULL
              AND locked_at > ${now - Duration.toMillis(TAKE_BACK_WITHIN)}`.pipe(
            Effect.flatMap(decodeRows),
            Effect.orDie,
          )
          const id = row?.decision_id ?? null
          if (row === undefined || id === null) return yield* new NothingToDecide()
          yield* Effect.gen(function* () {
            // The copy that was made then still knows what each photo was.
            yield* sql`
              UPDATE photos SET state = COALESCE((
                SELECT file.value ->> 'state' FROM reports, json_each(reports.files) AS file
                WHERE about_id = ${about} AND from_id = 'moderator'
                  AND file.value ->> 'id' = photos.id
                ORDER BY reported_at DESC LIMIT 1), 'checking')
              WHERE user_id = ${about} AND state = 'refused'`
            yield* openAgain(about, id)
            yield* sql`
              UPDATE chat_copies SET held_at = NULL, held_by = NULL, held_because = NULL
              WHERE held_because = ${HELD_BY_LOCK} AND ${about} IN (person_a, person_b)
                AND NOT EXISTS (SELECT 1 FROM locked_people WHERE about_id <> ${about}
                  AND about_id IN (person_a, person_b))`
            yield* sql`
              UPDATE profile_copies SET held_at = NULL, held_by = NULL, held_because = NULL
              WHERE held_because = ${HELD_BY_LOCK} AND user_id = ${about}`
            yield* sql`DELETE FROM decisions WHERE id = ${id}`
            // The reports wait again. The moderators' own copy has done its work, and the
            // clean-up deletes it.
            yield* sql`
              UPDATE reports SET locked_at = NULL,
                closed_at = CASE WHEN from_id = 'moderator' THEN 0
                  WHEN closed_at = locked_at THEN NULL ELSE closed_at END,
                decision_id = IIF(decision_id = ${id}, NULL, decision_id)
              WHERE about_id = ${about} AND locked_at IS NOT NULL`
          }).pipe(Effect.orDie)
          yield* chatsOf.lookAgain(about)
          yield* writeDown(by, "unlockedMaterial", about)
          // Last, so that it can be tried again if it stopped halfway.
          yield* sql`DELETE FROM locked_people WHERE about_id = ${about}`.pipe(Effect.orDie)
        }),
      })
    }),
  )
}
