import { PhotoId, UserId } from "@tact/api"
import type { KnownPerson } from "@tact/api/moderation"
import { Context, Effect, Layer, Schema } from "effect"
import { SqlClient } from "effect/sql"
import { Photos } from "../profiles/Photos.ts"

const decodePeople = Schema.decodeUnknownEffect(
  Schema.Array(Schema.Struct({ id: UserId, name: Schema.String, photo: Schema.NullOr(PhotoId) })),
)

/** The names that moderators may read. Never a login. */
export class KnownPeople extends Context.Service<
  KnownPeople,
  {
    /**
     * Leaves out whoever has no case, because their name is none of a moderator's business. The
     * photo is one that everybody sees, and there is none of locked material.
     */
    readonly among: (ids: ReadonlyArray<UserId>) => Effect.Effect<ReadonlyArray<KnownPerson>>
    /** People with a case whose name has these letters in it. */
    readonly named: (letters: string) => Effect.Effect<ReadonlyArray<UserId>>
  }
>()("@tact/server/KnownPeople") {
  static readonly layer = Layer.effect(
    KnownPeople,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      const photos = yield* Photos

      /** Everyone with a case. After the account is gone, the name is only in the reports. */
      const cases = sql`
        SELECT about_id AS id FROM reports UNION SELECT about_id FROM decisions
        UNION SELECT about_id FROM missed_dates WHERE answer IS NOT NULL`
      const nameOf = sql`COALESCE(
        (SELECT name FROM profiles WHERE user_id = cases.id),
        (SELECT profile ->> 'name' FROM reports
          WHERE about_id = cases.id AND copies_deleted_at IS NULL
          ORDER BY reported_at DESC LIMIT 1), '')`

      return KnownPeople.of({
        among: Effect.fn("KnownPeople.among")(function* (ids) {
          if (ids.length === 0) return []
          const people = yield* sql`
            SELECT id, ${nameOf} AS name,
              (SELECT photos.id FROM photos JOIN profiles USING (user_id)
                WHERE user_id = cases.id AND kind = 'photo' AND state = 'shown'
                  AND NOT EXISTS (SELECT 1 FROM reports
                    WHERE about_id = cases.id AND locked_at IS NOT NULL)
                ORDER BY place LIMIT 1) AS photo
            FROM (${cases}) AS cases
            WHERE id IN (SELECT value FROM json_each(${JSON.stringify(ids)}))`.pipe(
            Effect.flatMap(decodePeople),
            Effect.orDie,
          )
          return yield* Effect.forEach(people, ({ id, name, photo }) =>
            Effect.map(
              photo === null
                ? Effect.succeed(null)
                : photos.pathFor({ id: photo, isVideo: false }, "moderator"),
              (path) => ({ id, name, photo: path }),
            ),
          )
        }),
        named: Effect.fn("KnownPeople.named")(function* (letters) {
          const people = yield* sql`
            SELECT id, ${nameOf} AS name, NULL AS photo FROM (${cases}) AS cases
            WHERE instr(lower(${nameOf}), lower(${letters})) > 0`.pipe(
            Effect.flatMap(decodePeople),
            Effect.orDie,
          )
          return people.map(({ id }) => id)
        }),
      })
    }),
  )
}
