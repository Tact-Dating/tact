import { ChatId, type ChatSummary, LikeRefused, type Person, SeenBy, UserId } from "@tact/api"
import { Clock, Context, Duration, Effect, Layer, Schema } from "effect"
import { SqlClient } from "effect/sql"
import { ChatsOf } from "../chat/ChatsOf.ts"
import { newChatId } from "../region.ts"

/** Someone can still like a person they saw yesterday, with the app open since then. */
const SHOWN_FOR = Duration.toMillis(Duration.days(2))

const decodeOwn = Schema.decodeUnknownEffect(
  Schema.Array(Schema.Struct({ seen_by: SeenBy, has_photo: Schema.BooleanFromBit })),
)
const decodeOther = Schema.decodeUnknownEffect(
  Schema.Array(Schema.Struct({ user_id: UserId, name: Schema.String })),
)
const decodeMatch = Schema.decodeUnknownEffect(
  Schema.Array(Schema.Struct({ chat_id: ChatId, opened_at: Schema.NullOr(Schema.Int) })),
)

export class Likes extends Context.Service<
  Likes,
  {
    /** Opens a chat and returns it when the other person has liked them too. */
    readonly like: (me: Person, to: UserId) => Effect.Effect<ChatSummary | null, LikeRefused>
  }
>()("@tact/server/Likes") {
  static readonly layer = Layer.effect(
    Likes,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      const chatsOf = yield* ChatsOf

      const like = Effect.fn("Likes.like")(function* (me: Person, to: UserId) {
        const [own] = yield* sql`
          SELECT seen_by, EXISTS (SELECT 1 FROM photos WHERE photos.user_id = profiles.user_id
            AND state IN ('shown', 'blurred')) AS has_photo
          FROM profiles WHERE user_id = ${me.id}`.pipe(Effect.flatMap(decodeOwn), Effect.orDie)
        if (own?.seen_by === "nobody") return yield* new LikeRefused({ reason: "hidden" })
        if (!own?.has_photo) return yield* new LikeRefused({ reason: "noPhoto" })

        // Only someone from their feed. Otherwise a changed app could like everyone.
        const now = yield* Clock.currentTimeMillis
        yield* sql`
          INSERT INTO likes (from_id, to_id, liked_at)
          SELECT user_id, shown_id, ${now} FROM feed
          WHERE user_id = ${me.id} AND shown_id = ${to} AND added_at > ${now - SHOWN_FOR}
            AND NOT EXISTS (SELECT 1 FROM blocks
              WHERE (blocks.user_id = ${me.id} AND blocked_id = ${to})
                OR (blocks.user_id = ${to} AND blocked_id = ${me.id}))
          ON CONFLICT (from_id, to_id) DO NOTHING`.pipe(Effect.orDie)

        const [other] = yield* sql`
          SELECT user_id, name FROM profiles
          WHERE user_id = ${to} AND name IS NOT NULL AND seen_by <> 'nobody' AND closed_by IS NULL
            AND EXISTS (SELECT 1 FROM likes WHERE from_id = ${me.id} AND to_id = ${to})
            AND EXISTS (SELECT 1 FROM likes WHERE from_id = ${to} AND to_id = ${me.id})
            AND EXISTS (SELECT 1 FROM consents WHERE consents.user_id = profiles.user_id
              AND about = 'matching' AND withdrawn_at IS NULL)
            AND EXISTS (SELECT 1 FROM face_checks WHERE face_checks.user_id = profiles.user_id
              AND passed_at IS NOT NULL AND asked_again_at IS NULL)`.pipe(
          Effect.flatMap(decodeOther),
          Effect.orDie,
        )
        if (other === undefined) return null

        const [a, b] = me.id < to ? [me.id, to] : [to, me.id]
        const isPair = sql`person_a = ${a} AND person_b = ${b}`
        yield* sql`
          INSERT INTO matches (person_a, person_b, chat_id, matched_at)
          VALUES (${a}, ${b}, ${newChatId()}, ${now})
          ON CONFLICT (person_a, person_b) DO NOTHING`.pipe(Effect.orDie)
        const [match] = yield* sql`SELECT chat_id, opened_at FROM matches WHERE ${isPair}`.pipe(
          Effect.flatMap(decodeMatch),
          Effect.orDie,
        )
        if (match === undefined) return null
        const peer = { id: other.user_id, name: other.name }
        // Both hearts can arrive at once. The chat then opens once and answers twice.
        const recent = match.opened_at === null || match.opened_at > now - 60_000
        if (!recent) return null
        const { endsAt } = yield* chatsOf.open({ id: match.chat_id, people: [me, peer] })
        yield* sql`
          UPDATE matches SET opened_at = ${now} WHERE ${isPair} AND opened_at IS NULL`.pipe(
          Effect.orDie,
        )
        return { id: match.chat_id, peer, photo: null, endsAt }
      })

      return Likes.of({ like })
    }),
  )
}
