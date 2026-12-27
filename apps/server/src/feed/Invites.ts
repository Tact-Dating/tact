import {
  ChatId,
  type FeedPerson,
  INVITE_FOR,
  INVITE_LASTS,
  INVITED_SHOWN,
  type Invite,
  InviteCode,
  LIKES_STAY,
  LikeRefused,
  newInviteCode,
  type OpenedInvite,
  UserId,
} from "@tact/api"
import { Clock, Context, Duration, Effect, Layer, Schema } from "effect"
import { SqlClient } from "effect/sql"
import { Feeds } from "./Feeds.ts"

/** Wrong codes in a day. The app only sends codes that can exist, so nobody needs more for typos. */
const TRIES = 10
const TRIES_FOR = Duration.toMillis(Duration.days(1))

const decodeInvites = Schema.decodeUnknownEffect(
  Schema.Array(Schema.Struct({ code: Schema.NullOr(InviteCode) })),
)
const decodeIds = Schema.decodeUnknownEffect(Schema.Array(Schema.Struct({ id: UserId })))

const decodeAnswers = Schema.decodeUnknownEffect(
  Schema.Array(Schema.Struct({ answer: Schema.NullOr(Schema.String) })),
)
const decodeChats = Schema.decodeUnknownEffect(Schema.Array(Schema.Struct({ id: ChatId })))

/**
 * Links to send to others. Whoever comes with one sees who sent it, and decides alone whether
 * the other one ever learns about it. Until then, and for good if they keep it to themselves,
 * Feeds keeps the two apart if they joined with the link. Those who had an account before may
 * have met there already, so for them it goes on as if they had never opened the link.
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
    /** For someone who has an account. */
    readonly open: (me: UserId, code: InviteCode) => Effect.Effect<OpenedInvite>
    /** Who invited them, as long as they have not answered. The newest one if there are more. */
    readonly inviter: (me: UserId) => Effect.Effect<FeedPerson | null>
    /** Returns whether they say hello to this person now. A second answer changes nothing. */
    readonly answer: (
      me: UserId,
      inviter: UserId,
      hello: boolean,
    ) => Effect.Effect<boolean, LikeRefused>
    /** Those who came with their link and say hello. The first one first. */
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
          WHERE user_id = ${me} AND answer IS NULL AND ${hasPassed(me)}
          ORDER BY joined_at DESC, inviter_id LIMIT ${INVITE_FOR}`.pipe(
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

      /** Counts a try with a code. False when they had too many. */
      const mayTry = Effect.fnUntraced(function* (me: UserId) {
        const now = yield* Clock.currentTimeMillis
        const isOver = sql`COALESCE(invite_tried_at, 0) <= ${now - TRIES_FOR}`
        const rows = yield* sql`
          UPDATE profiles SET invite_tries = IIF(${isOver}, 1, invite_tries + 1),
            invite_tried_at = IIF(${isOver}, ${now}, invite_tried_at)
          WHERE user_id = ${me} AND (${isOver} OR invite_tries < ${TRIES})
          RETURNING user_id AS id`.pipe(Effect.orDie)
        return rows.length > 0
      })

      /** Only wrong codes are guesses, so someone can open the same link as often as they like. */
      const wasNoGuess = (me: UserId) =>
        sql`UPDATE profiles SET invite_tries = MAX(invite_tries - 1, 0) WHERE user_id = ${me}`.pipe(
          Effect.orDie,
        )

      const countOne = (code: InviteCode) =>
        sql`UPDATE invites SET joined = joined + 1 WHERE code = ${code}`.pipe(Effect.orDie)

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
            SELECT 1 FROM profiles WHERE user_id = ${me} AND set_up_at IS NULL`.pipe(Effect.orDie)
          if (joining.length === 0 || !(yield* mayTry(me))) return
          const invited = yield* sql`
            INSERT INTO invited (user_id, inviter_id, joined_at)
            SELECT ${me}, invites.user_id, ${now} FROM invites
            JOIN profiles ON profiles.user_id = invites.user_id
            WHERE code = ${code} AND made_at > ${old} AND joined < ${INVITE_FOR}
              AND invites.user_id <> ${me} AND closed_by IS NULL
              AND NOT EXISTS (SELECT 1 FROM invited WHERE invited.user_id = ${me})
            ON CONFLICT (user_id, inviter_id) DO NOTHING
            RETURNING inviter_id AS id`.pipe(Effect.orDie)
          if (invited.length === 0) return
          yield* countOne(code)
        }),

        open: Effect.fn("Invites.open")(function* (me, code) {
          const nobody: OpenedInvite = { _tag: "Nobody" }
          if (!(yield* mayTry(me))) return nobody
          const now = yield* Clock.currentTimeMillis
          const old = yield* longAgo
          const [from] = yield* sql`
            SELECT user_id AS id FROM invites
            WHERE code = ${code} AND (user_id = ${me} OR (made_at > ${old}
              AND (joined < ${INVITE_FOR} OR EXISTS (SELECT 1 FROM invited
                WHERE invited.user_id = ${me} AND inviter_id = invites.user_id))))`.pipe(
            Effect.flatMap(decodeIds),
            Effect.orDie,
          )
          if (from === undefined) return nobody
          yield* wasNoGuess(me)
          if (from.id === me) return { _tag: "Own" }

          const [chat] = yield* sql`
            SELECT id FROM chats
            WHERE ((person_a = ${me} AND person_b = ${from.id})
                OR (person_a = ${from.id} AND person_b = ${me}))
              AND left_by IS NULL AND (ends_at IS NULL OR ends_at > ${now})
              AND NOT EXISTS (SELECT 1 FROM blocks
                WHERE (blocks.user_id = ${me} AND blocked_id = ${from.id})
                  OR (blocks.user_id = ${from.id} AND blocked_id = ${me}))
              AND NOT EXISTS (SELECT 1 FROM profiles
                WHERE user_id = ${from.id} AND closed_by IS NOT NULL)`.pipe(
            Effect.flatMap(decodeChats),
            Effect.orDie,
          )
          if (chat !== undefined) return { _tag: "Chat", id: chat.id }

          // Also not while the two rest from a chat that has ended.
          if ((yield* feeds.among(me, [from.id])).length === 0) return nobody
          const [before] = yield* sql`
            SELECT answer FROM invited WHERE user_id = ${me} AND inviter_id = ${from.id}`.pipe(
            Effect.flatMap(decodeAnswers),
            Effect.orDie,
          )
          // Whoever was let go hears the same, and can't say hello again and again.
          if (before?.answer === "hello" || before?.answer === "dismissed")
            return { _tag: "SaidHello" }
          yield* sql`
            INSERT INTO invited (user_id, inviter_id, joined_at, was_here)
            VALUES (${me}, ${from.id}, ${now}, 1)
            ON CONFLICT (user_id, inviter_id) DO UPDATE
              SET joined_at = excluded.joined_at, answer = NULL, answered_at = NULL`.pipe(
            Effect.orDie,
          )
          if (before === undefined) yield* countOne(code)
          return { _tag: "Inviter" }
        }),

        answer: Effect.fn("Invites.answer")(function* (me, inviter, hello) {
          // Hidden, they would wait for an answer from someone who can't see them.
          if (hello && (yield* feeds.seenBy(me)) === "nobody")
            return yield* new LikeRefused({ reason: "hidden" })
          const now = yield* Clock.currentTimeMillis
          // The like comes first, so that asking again mends it if the second step fails.
          if (hello) {
            yield* sql`
              INSERT INTO likes (from_id, to_id, liked_at)
              SELECT user_id, inviter_id, ${now} FROM invited
              WHERE user_id = ${me} AND inviter_id = ${inviter} AND answer IS NULL
              ON CONFLICT (from_id, to_id) DO NOTHING`.pipe(Effect.orDie)
          }
          yield* sql`
            UPDATE invited SET answer = ${hello ? "hello" : "private"}, answered_at = ${now}
            WHERE user_id = ${me} AND inviter_id = ${inviter} AND answer IS NULL`.pipe(Effect.orDie)
          const said = yield* sql`
            SELECT 1 FROM invited
            WHERE user_id = ${me} AND inviter_id = ${inviter} AND answer = 'hello'`.pipe(
            Effect.orDie,
          )
          return hello && said.length > 0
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
            UPDATE invited SET answer = 'dismissed'
            WHERE user_id = ${other} AND inviter_id = ${me} AND answer = 'hello'`.pipe(Effect.orDie)
        }),

        // A hello ends together with its like. Whoever joined with a link and said nothing or kept
        // it to themselves was promised that the two don't meet.
        cleanUp: Effect.gen(function* () {
          const old = (yield* Clock.currentTimeMillis) - Duration.toMillis(LIKES_STAY)
          yield* sql`
            DELETE FROM invited
            WHERE (answer IN ('hello', 'dismissed') AND answered_at <= ${old})
              OR (was_here = 1 AND joined_at <= ${old} AND COALESCE(answered_at, 0) <= ${old})`.pipe(
            Effect.orDie,
          )
        }).pipe(Effect.withSpan("Invites.cleanUp")),
      })
    }),
  )
}
