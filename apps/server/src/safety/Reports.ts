import { ageOn, type ReportReason, type UserId } from "@tact/api"
import { Clock, Context, Effect, Layer, Schema, Struct } from "effect"
import { SqlClient } from "effect/sql"
import { ChatsOf } from "../chat/ChatsOf.ts"
import { dayInCountry } from "../country.ts"
import { DetailsRow, detailsOf } from "../profiles/Profiles.ts"
import { newReportId } from "../region.ts"
import { Blocks } from "./Blocks.ts"

const decodeProfiles = Schema.decodeUnknownEffect(
  Schema.Array(Schema.Struct({ ...DetailsRow.fields, name: Schema.String })),
)

export interface NewReport {
  readonly about: UserId
  readonly reason: ReportReason
  readonly note: string
}

/** What people tell us about others. */
export class Reports extends Context.Service<
  Reports,
  {
    /**
     * Keeps a copy of the profile and of the chat, and then blocks the person. Sent
     * again, it changes nothing about a report that is still open.
     */
    readonly add: (me: UserId, report: NewReport) => Effect.Effect<void>
  }
>()("@tact/server/Reports") {
  static readonly layer = Layer.effect(
    Reports,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      const chatsOf = yield* ChatsOf
      const blocks = yield* Blocks

      return Reports.of({
        add: Effect.fn("Reports.add")(function* (me, { about, reason, note }) {
          if (!(yield* blocks.haveMet(me, about))) return
          const [row] = yield* sql`
            SELECT * FROM profiles
            WHERE user_id = ${about} AND name IS NOT NULL AND sex IS NOT NULL`.pipe(
            Effect.flatMap(decodeProfiles),
            Effect.orDie,
          )
          if (row !== undefined) {
            const now = yield* Clock.currentTimeMillis
            const profile = {
              name: row.name,
              age: ageOn(dayInCountry(now), row.birth_date),
              // Who they want to meet is nobody's business, and no case needs it.
              details: Struct.omit(detailsOf(row), ["wantsToMeet", "showsSign"]),
            }
            // Before blocking, which deletes the chat. If it can't be read, the whole
            // report fails, and the app asks to send it again.
            const messages = yield* chatsOf.copyBetween(me, about)
            yield* sql`
              INSERT INTO reports (id, from_id, about_id, reason, note, reported_at, profile, messages)
              VALUES (${newReportId()}, ${me}, ${about}, ${reason}, ${note.trim()}, ${now},
                ${JSON.stringify(profile)}, ${JSON.stringify(messages)})
              ON CONFLICT DO NOTHING`.pipe(Effect.orDie)
          }
          yield* blocks.add(me, about)
        }),
      })
    }),
  )
}
