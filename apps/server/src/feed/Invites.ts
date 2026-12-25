import {
  type FeedPerson,
  INVITE_FOR,
  INVITE_LASTS,
  INVITED_SHOWN,
  type Invite,
  InviteCode,
  LIKES_STAY,
  newInviteCode,
  UserId,
} from "@tact/api"
import { Clock, Context, Duration, Effect, Layer, Schema } from "effect"
import { SqlClient } from "effect/sql"
import { Feeds } from "./Feeds.ts"

/** The app only sends codes that can exist, so nobody needs more for typos. */
const TRIES = 10

const decodeInvites = Schema.decodeUnknownEffect(
  Schema.Array(Schema.Struct({ code: Schema.NullOr(InviteCode) })),
)
const decodeIds = Schema.decodeUnknownEffect(Schema.Array(Schema.Struct({ id: UserId })))

/**
 * Links to people who are not in Tact yet. Whoever joins with one sees who sent it, and
 * decides alone whether the other one ever learns about it. Until then, and for good if
 * they keep it to themselves, Feeds keeps the two apart.
 */
export class Invites extends Context.Service<
  Invites,
  {
    /** The own link. Makes one at first, and when the last one has ended. */
    readonly mine: (me: UserId) => Effect.Effect<Invite>
    /** The old code never works again, whichever it is. */
    readonly set: (me: UserId, on: boolean) => Effect.Effect<Invite>
    /** For someone who is just joining. Does nothing for others, or with a wrong code. */
    readonly use: (me: UserId, code: InviteCode) => Effect.Effect<void>
    /** Who invited them, as long as they have not answered. */
    readonly inviter: (me: UserId) => Effect.Effect<FeedPerson | null>
    readonly answer: (me: UserId, hello: boolean) => Effect.Effect<void>
    /** Those who joined with their link and say hello. The first one first. */
    readonly waiting: (me: UserId) => Effect.Effect<ReadonlyArray<FeedPerson>>
    /** One of these people, for a look at the whole profile. */
    readonly person: (me: UserId, other: UserId) => Effect.Effect<FeedPerson | null>
    /** Lets go of one of them. From then on they are strangers who may meet in the feed. */
    readonly dismiss: (me: UserId, other: UserId) => Effect.Effect<void>
    readonly cleanUp: Effect.Effect<void>
  }
>()("@tact/server/Invites") {
  static readonly layer = Layer.effect(
    Invites,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      const feeds = yield* Feeds

      const longAgo = Effect.map(
        Clock.currentTimeMillis,
        (now) => now - Duration.toMillis(INVITE_LASTS),
      )

      /** Whoever has not passed the face check sees nobody this way, and learns nothing. */
      const hasPassed = (me: UserId) => sql`EXISTS (SELECT 1 FROM face_checks
        WHERE face_checks.user_id = ${me} AND passed_at IS NOT NULL AND asked_again_at IS NULL)`

      const read = (me: UserId) =>
        sql`SELECT code FROM invites WHERE user_id = ${me}`.pipe(
          Effect.flatMap(decodeInvites),
          Effect.map(([invite]): Invite => invite ?? { code: null }),
          Effect.orDie,
        )

      /** Two people can get the same code by chance, so it tries again. */
      const withNewCode = (write: (code: InviteCode) => Effect.Effect<unknown, unknown>) =>
        Effect.suspend(() => write(newInviteCode())).pipe(Effect.retry({ times: 3 }), Effect.orDie)

      const inviter = Effect.fn("Invites.inviter")(function* (me: UserId) {
        const ids = yield* sql`
          SELECT inviter_id AS id FROM invited
          WHERE user_id = ${me} AND answer IS NULL AND ${hasPassed(me)}`.pipe(
          Effect.flatMap(decodeIds),
          Effect.orDie,
        )
        const [person] = yield* feeds.among(
          me,
          ids.map(({ id }) => id),
        )
        return person ?? null
      })

      const waiting = Effect.fn("Invites.waiting")(function* (me: UserId) {
        const ids = yield* sql`
          SELECT invited.user_id AS id FROM invited
          JOIN likes ON from_id = invited.user_id AND to_id = inviter_id
          WHERE inviter_id = ${me} AND answer = 'hello' AND ${hasPassed(me)}
            AND NOT EXISTS (SELECT 1 FROM likes AS mine
              WHERE mine.from_id = ${me} AND mine.to_id = invited.user_id)
          ORDER BY answered_at, invited.user_id LIMIT ${INVITE_FOR}`.pipe(
          Effect.flatMap(decodeIds),
          Effect.orDie,
        )
        const people = yield* feeds.among(
          me,
          ids.map(({ id }) => id),
        )
        return people.slice(0, INVITED_SHOWN)
      })

      return Invites.of({
        inviter,
        waiting,
        person: Effect.fn("Invites.person")(function* (me, other) {
          const people = [yield* inviter(me), ...(yield* waiting(me))]
          return people.find((person) => person?.id === other) ?? null
        }),
        mine: Effect.fn("Invites.mine")(function* (me) {
          const now = yield* Clock.currentTimeMillis
          const old = yield* longAgo
          yield* withNewCode(
            (code) => sql`
              INSERT INTO invites (user_id, code, made_at) VALUES (${me}, ${code}, ${now})
              ON CONFLICT (user_id) DO UPDATE
                SET code = excluded.code, made_at = excluded.made_at, joined = 0
                WHERE code IS NOT NULL AND (made_at <= ${old} OR joined >= ${INVITE_FOR})`,
          )
          return yield* read(me)
        }),

        set: Effect.fn("Invites.set")(function* (me, on) {
          const now = yield* Clock.currentTimeMillis
          yield* withNewCode(
            (code) => sql`
              INSERT INTO invites (user_id, code, made_at)
              VALUES (${me}, ${on ? code : null}, ${now})
              ON CONFLICT (user_id) DO UPDATE
                SET code = excluded.code, made_at = excluded.made_at, joined = 0`,
          )
          return yield* read(me)
        }),

        use: Effect.fn("Invites.use")(function* (me, code) {
          const now = yield* Clock.currentTimeMillis
          const old = yield* longAgo
          const joining = yield* sql`
            UPDATE profiles SET invite_tries = invite_tries + 1
            WHERE user_id = ${me} AND set_up_at IS NULL AND invite_tries < ${TRIES}
            RETURNING user_id AS id`.pipe(Effect.orDie)
          if (joining.length === 0) return
          const invited = yield* sql`
            INSERT INTO invited (user_id, inviter_id, joined_at)
            SELECT ${me}, invites.user_id, ${now} FROM invites
            JOIN profiles ON profiles.user_id = invites.user_id
            WHERE code = ${code} AND made_at > ${old} AND joined < ${INVITE_FOR}
              AND invites.user_id <> ${me} AND closed_by IS NULL
            ON CONFLICT (user_id) DO NOTHING
            RETURNING inviter_id AS id`.pipe(Effect.orDie)
          if (invited.length === 0) return
          yield* sql`UPDATE invites SET joined = joined + 1 WHERE code = ${code}`.pipe(Effect.orDie)
        }),

        answer: Effect.fn("Invites.answer")(function* (me, hello) {
          const now = yield* Clock.currentTimeMillis
          // The like comes first, so that asking again mends it if the second step fails.
          if (hello) {
            yield* sql`
              INSERT INTO likes (from_id, to_id, liked_at)
              SELECT user_id, inviter_id, ${now} FROM invited
              WHERE user_id = ${me} AND answer IS NULL
              ON CONFLICT (from_id, to_id) DO NOTHING`.pipe(Effect.orDie)
          }
          yield* sql`
            UPDATE invited SET answer = ${hello ? "hello" : "private"}, answered_at = ${now}
            WHERE user_id = ${me} AND answer IS NULL`.pipe(Effect.orDie)
        }),

        dismiss: Effect.fn("Invites.dismiss")(function* (me, other) {
          // Without the like, or they would be the first one in the next feed.
          yield* sql`
            DELETE FROM likes WHERE from_id = ${other} AND to_id = ${me}
              AND EXISTS (SELECT 1 FROM invited
                WHERE user_id = ${other} AND inviter_id = ${me} AND answer = 'hello')`.pipe(
            Effect.orDie,
          )
          yield* sql`
            DELETE FROM invited
            WHERE user_id = ${other} AND inviter_id = ${me} AND answer = 'hello'`.pipe(Effect.orDie)
        }),

        // Only a hello ends, together with its like. Whoever said nothing or kept it to
        // themselves was promised that the two don't meet.
        cleanUp: Effect.gen(function* () {
          const old = (yield* Clock.currentTimeMillis) - Duration.toMillis(LIKES_STAY)
          yield* sql`DELETE FROM invited WHERE answer = 'hello' AND answered_at <= ${old}`.pipe(
            Effect.orDie,
          )
        }).pipe(Effect.withSpan("Invites.cleanUp")),
      })
    }),
  )
}
