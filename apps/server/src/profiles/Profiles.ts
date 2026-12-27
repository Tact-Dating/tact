import {
  ageOn,
  type ChatSummary,
  type MyProfile,
  type ProfileChange,
  ProfileDetails,
  ProfileUnfinished,
  signOf,
  UserId,
} from "@tact/api"
import { Clock, Context, Effect, Layer, Schema } from "effect"
import { SqlClient } from "effect/sql"
import { dayInCountry } from "../country.ts"
import { Badges } from "./Badges.ts"
import { PhotoMatches } from "./PhotoMatches.ts"
import { Photos } from "./Photos.ts"

const fields = ProfileDetails.fields

/** How the details are stored. The columns have the names from here. */
export const DetailsRow = Schema.Struct({
  birth_date: Schema.String,
  sex: fields.sex,
  wants_to_meet: Schema.fromJsonString(fields.wantsToMeet),
  look: fields.look,
  line: Schema.String,
  tastes: Schema.fromJsonString(fields.tastes),
  here_for: fields.hereFor,
  languages: Schema.fromJsonString(fields.languages),
  drinking: fields.drinking,
  height: fields.height,
  shows_sign: Schema.BooleanFromBit,
  hidden_badges: Schema.fromJsonString(fields.hiddenBadges),
})
/** The details in the shape that the app gets. */
export const detailsOf = (row: typeof DetailsRow.Type): ProfileDetails => ({
  sex: row.sex,
  wantsToMeet: row.wants_to_meet,
  look: row.look,
  line: row.line,
  tastes: row.tastes,
  hereFor: row.here_for,
  languages: row.languages,
  drinking: row.drinking,
  height: row.height,
  showsSign: row.shows_sign,
  hiddenBadges: row.hidden_badges,
})
const decodeAbout = Schema.decodeUnknownEffect(
  Schema.Array(
    Schema.Struct({
      user_id: UserId,
      line: Schema.String,
      tastes: Schema.fromJsonString(fields.tastes),
      here_for: fields.hereFor,
    }),
  ),
)
const decodeRows = Schema.decodeUnknownEffect(Schema.Array(DetailsRow))

/** What people say about themselves after sign-up. */
export class Profiles extends Context.Service<
  Profiles,
  {
    readonly mine: (id: UserId) => Effect.Effect<MyProfile>
    /** Changes only what is in `change`. */
    readonly save: (id: UserId, change: ProfileChange) => Effect.Effect<MyProfile>
    /** What a chat shows of several people. Not of someone who took their consent back. */
    readonly aboutAll: (
      ids: ReadonlyArray<UserId>,
    ) => Effect.Effect<ReadonlyMap<UserId, NonNullable<ChatSummary["about"]>>>
    /** From now on others can see them. */
    readonly finish: (id: UserId) => Effect.Effect<void, ProfileUnfinished>
  }
>()("@tact/server/Profiles") {
  static readonly layer = Layer.effect(
    Profiles,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      const photos = yield* Photos
      const badges = yield* Badges
      const matches = yield* PhotoMatches

      const mine = Effect.fn("Profiles.mine")(function* (id: UserId) {
        const [row] = yield* sql`
          SELECT birth_date, sex, wants_to_meet, look, line, tastes, here_for, languages, drinking, height,
            shows_sign, hidden_badges
          FROM profiles WHERE user_id = ${id}`.pipe(Effect.flatMap(decodeRows), Effect.orDie)
        if (row === undefined) return yield* Effect.die("A person without a profile")
        return {
          details: detailsOf(row),
          photos: yield* photos.listFor(id, "owner"),
          video: yield* photos.videoFor(id, "owner"),
          age: ageOn(dayInCountry(yield* Clock.currentTimeMillis), row.birth_date),
          sign: signOf(row.birth_date),
          badges: (yield* badges.earnedBy([id])).get(id) ?? [],
          matches: yield* matches.mine(id),
        } satisfies MyProfile
      })

      return Profiles.of({
        mine,
        save: Effect.fn("Profiles.save")(function* (id, change) {
          const { wantsToMeet, hereFor, showsSign, hiddenBadges, tastes, languages, ...rest } =
            change
          const columns = {
            ...rest,
            ...(wantsToMeet !== undefined && { wants_to_meet: JSON.stringify(wantsToMeet) }),
            ...(tastes !== undefined && { tastes: JSON.stringify(tastes) }),
            ...(languages !== undefined && { languages: JSON.stringify(languages) }),
            ...(hereFor !== undefined && { here_for: hereFor }),
            ...(showsSign !== undefined && { shows_sign: showsSign ? 1 : 0 }),
            ...(hiddenBadges !== undefined && { hidden_badges: JSON.stringify(hiddenBadges) }),
          }
          if (Object.keys(columns).length > 0) {
            yield* sql`UPDATE profiles SET ${sql.update(columns)} WHERE user_id = ${id}`.pipe(
              Effect.orDie,
            )
          }
          return yield* mine(id)
        }),
        aboutAll: Effect.fn("Profiles.aboutAll")(function* (ids) {
          const rows = yield* sql`
            SELECT user_id, line, tastes, here_for FROM profiles
            WHERE user_id IN (SELECT value FROM json_each(${JSON.stringify(ids)}))
              AND EXISTS (SELECT 1 FROM consents WHERE consents.user_id = profiles.user_id
                AND about = 'matching' AND withdrawn_at IS NULL)`.pipe(
            Effect.flatMap(decodeAbout),
            Effect.orDie,
          )
          return new Map(
            rows.map(({ user_id, here_for: hereFor, ...about }) => [
              user_id,
              { ...about, hereFor },
            ]),
          )
        }),
        finish: Effect.fn("Profiles.finish")(function* (id) {
          const { details, photos } = yield* mine(id)
          // A refused photo doesn't count: others would see nobody.
          if (!photos.some(({ state }) => state !== "refused" && state !== "asked")) {
            return yield* new ProfileUnfinished({ missing: "photo" })
          }
          if (details.hereFor === null) return yield* new ProfileUnfinished({ missing: "hereFor" })
          const now = yield* Clock.currentTimeMillis
          yield* sql`
            UPDATE profiles SET set_up_at = ${now}
            WHERE user_id = ${id} AND set_up_at IS NULL`.pipe(Effect.orDie)
        }),
      })
    }),
  )
}
