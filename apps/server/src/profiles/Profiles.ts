import {
  ageOn,
  type MyProfile,
  type ProfileChange,
  ProfileDetails,
  ProfileUnfinished,
  signOf,
  type UserId,
} from "@tact/api"
import { Clock, Context, Effect, Layer, Schema } from "effect"
import { SqlClient } from "effect/sql"
import { dayInCountry } from "../country.ts"
import { Photos } from "./Photos.ts"

const fields = ProfileDetails.fields

/** How the details are stored. The columns have the names from here. */
const DetailsRow = Schema.Struct({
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
})
const decodeRows = Schema.decodeUnknownEffect(Schema.Array(DetailsRow))

/** What people say about themselves after sign-up. */
export class Profiles extends Context.Service<
  Profiles,
  {
    readonly mine: (id: UserId) => Effect.Effect<MyProfile>
    /** Changes only what is in `change`. */
    readonly save: (id: UserId, change: ProfileChange) => Effect.Effect<MyProfile>
    /** From now on others can see them. */
    readonly finish: (id: UserId) => Effect.Effect<void, ProfileUnfinished>
  }
>()("@tact/server/Profiles") {
  static readonly layer = Layer.effect(
    Profiles,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      const photos = yield* Photos

      const mine = Effect.fn("Profiles.mine")(function* (id: UserId) {
        const [row] = yield* sql`
          SELECT birth_date, sex, wants_to_meet, look, line, tastes, here_for, languages, drinking, height, shows_sign
          FROM profiles WHERE user_id = ${id}`.pipe(Effect.flatMap(decodeRows), Effect.orDie)
        if (row === undefined) return yield* Effect.die("A person without a profile")
        const { birth_date, wants_to_meet, here_for, shows_sign, ...rest } = row
        return {
          details: {
            ...rest,
            wantsToMeet: wants_to_meet,
            hereFor: here_for,
            showsSign: shows_sign,
          },
          photos: yield* photos.listFor(id, "owner"),
          age: ageOn(dayInCountry(yield* Clock.currentTimeMillis), birth_date),
          sign: signOf(birth_date),
        } satisfies MyProfile
      })

      return Profiles.of({
        mine,
        save: Effect.fn("Profiles.save")(function* (id, change) {
          const { wantsToMeet, hereFor, showsSign, tastes, languages, ...rest } = change
          const columns = {
            ...rest,
            ...(wantsToMeet !== undefined && { wants_to_meet: JSON.stringify(wantsToMeet) }),
            ...(tastes !== undefined && { tastes: JSON.stringify(tastes) }),
            ...(languages !== undefined && { languages: JSON.stringify(languages) }),
            ...(hereFor !== undefined && { here_for: hereFor }),
            ...(showsSign !== undefined && { shows_sign: showsSign ? 1 : 0 }),
          }
          if (Object.keys(columns).length > 0) {
            yield* sql`UPDATE profiles SET ${sql.update(columns)} WHERE user_id = ${id}`.pipe(
              Effect.orDie,
            )
          }
          return yield* mine(id)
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
