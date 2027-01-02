import {
  ChatId,
  type ChatSummary,
  LikeRefused,
  type MessageId,
  NoteRefused,
  type Person,
  SeenBy,
  UserId,
} from "@tact/api"
import { Clock, Context, Duration, Effect, Layer, Schema } from "effect"
import { SqlClient } from "effect/sql"
import { ChatsOf } from "../chat/ChatsOf.ts"
import { Purse } from "../diamonds/Purse.ts"
import { newChatId } from "../region.ts"
import { onlyByLikes } from "./onlyByLikes.ts"

/** Someone can still like a person they saw yesterday, with the app open since then. */
const SHOWN_FOR = Duration.toMillis(Duration.days(2))

const decodeOwn = Schema.decodeUnknownEffect(
  Schema.Array(Schema.Struct({ seen_by: SeenBy, has_photo: Schema.BooleanFromBit })),
)
const decodeOther = Schema.decodeUnknownEffect(
  Schema.Array(Schema.Struct({ id: UserId, name: Schema.String })),
)
const Match = Schema.Struct({
  chat_id: ChatId,
  opened_at: Schema.NullOr(Schema.Int),
  note_id: Schema.NullOr(Schema.String),
})
const decodeMatch = Schema.decodeUnknownEffect(Schema.Array(Match))

/** The two ways to get to know someone: two likes, or a diamond with a note. */
export class Likes extends Context.Service<
  Likes,
  {
    /** Opens a chat and returns it when the other person has liked them too. */
    readonly like: (me: Person, to: UserId) => Effect.Effect<ChatSummary | null, LikeRefused>
    /** Spends a diamond and opens a chat that starts with the note. Sent twice, it costs one. */
    readonly sendNote: (
      me: Person,
      to: UserId,
      note: { readonly id: MessageId; readonly text: string },
    ) => Effect.Effect<ChatId, NoteRefused>
  }
>()("@tact/server/Likes") {
  static readonly layer = Layer.effect(
    Likes,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      const chatsOf = yield* ChatsOf
      const purse = yield* Purse

      /** Why others would not know who this person is. */
      const missingIn = Effect.fnUntraced(function* (me: Person) {
        const [own] = yield* sql`
          SELECT seen_by, EXISTS (SELECT 1 FROM photos WHERE photos.user_id = profiles.user_id
            AND kind = 'photo' AND state IN ('shown', 'blurred')) AS has_photo
          FROM profiles WHERE user_id = ${me.id}`.pipe(Effect.flatMap(decodeOwn), Effect.orDie)
        if (own?.seen_by === "nobody") return "hidden"
        return own?.has_photo ? null : "noPhoto"
      })

      /** The other person, if a chat with them may open now. */
      const reachable = Effect.fnUntraced(function* (me: Person, to: UserId) {
        const [other] = yield* sql`
          SELECT user_id AS id, name FROM profiles
          WHERE user_id = ${to} AND name IS NOT NULL AND seen_by <> 'nobody' AND closed_by IS NULL
            AND EXISTS (SELECT 1 FROM consents WHERE consents.user_id = profiles.user_id
              AND about = 'matching' AND withdrawn_at IS NULL)
            AND EXISTS (SELECT 1 FROM face_checks WHERE face_checks.user_id = profiles.user_id
              AND passed_at IS NOT NULL AND asked_again_at IS NULL)
            AND NOT EXISTS (SELECT 1 FROM blocks
              WHERE (blocks.user_id = ${me.id} AND blocked_id = ${to})
                OR (blocks.user_id = ${to} AND blocked_id = ${me.id}))`.pipe(
          Effect.flatMap(decodeOther),
          Effect.orDie,
        )
        return other
      })

      const pairOf = (me: Person, to: UserId) =>
        me.id < to ? ([me.id, to] as const) : ([to, me.id] as const)

      const matchOf = Effect.fnUntraced(function* (me: Person, to: UserId) {
        const [a, b] = pairOf(me, to)
        const [match] = yield* sql`
          SELECT chat_id, opened_at, note_id FROM matches
          WHERE person_a = ${a} AND person_b = ${b}`.pipe(Effect.flatMap(decodeMatch), Effect.orDie)
        return match
      })

      /** The match of the two. There is only one at a time, whoever is first. */
      const makeMatch = Effect.fnUntraced(function* (
        me: Person,
        to: UserId,
        noteId: string | null,
      ) {
        const [a, b] = pairOf(me, to)
        const now = yield* Clock.currentTimeMillis
        yield* sql`
          INSERT INTO matches (person_a, person_b, chat_id, matched_at, note_id)
          VALUES (${a}, ${b}, ${newChatId()}, ${now}, ${noteId})
          ON CONFLICT (person_a, person_b) DO NOTHING`.pipe(Effect.orDie)
        return yield* matchOf(me, to)
      })

      /** Opening again is for an answer that got lost, or for two hearts at once. */
      const canOpen = (match: typeof Match.Type, now: number) =>
        match.opened_at === null || match.opened_at > now - 60_000

      const opened = Effect.fnUntraced(function* (match: typeof Match.Type) {
        const now = yield* Clock.currentTimeMillis
        yield* sql`
          UPDATE matches SET opened_at = ${now}
          WHERE chat_id = ${match.chat_id} AND opened_at IS NULL`.pipe(Effect.orDie)
      })

      const like = Effect.fn("Likes.like")(function* (me: Person, to: UserId) {
        const missing = yield* missingIn(me)
        if (missing !== null) return yield* new LikeRefused({ reason: missing })

        // Only someone from their feed, or who joined with their link and says hello.
        // Otherwise a changed app could like everyone.
        const now = yield* Clock.currentTimeMillis
        const [a, b] = pairOf(me, to)
        yield* sql`
          INSERT INTO likes (from_id, to_id, liked_at)
          SELECT ${me.id}, ${to}, ${now}
          WHERE (EXISTS (SELECT 1 FROM feed
              WHERE user_id = ${me.id} AND shown_id = ${to} AND added_at > ${now - SHOWN_FOR})
            OR EXISTS (SELECT 1 FROM invited
              WHERE inviter_id = ${me.id} AND invited.user_id = ${to} AND answer = 'hello'))
            AND NOT EXISTS (SELECT 1 FROM blocks
              WHERE (blocks.user_id = ${me.id} AND blocked_id = ${to})
                OR (blocks.user_id = ${to} AND blocked_id = ${me.id}))
            -- Still on the screen from before their chat, which has ended.
            AND NOT EXISTS (SELECT 1 FROM matches
              WHERE person_a = ${a} AND person_b = ${b} AND rests_until IS NOT NULL)
          ON CONFLICT (from_id, to_id) DO NOTHING`.pipe(Effect.orDie)
        const both = yield* sql`
          SELECT 1 FROM likes AS mine JOIN likes AS theirs
            ON theirs.from_id = mine.to_id AND theirs.to_id = mine.from_id
          WHERE mine.from_id = ${me.id} AND mine.to_id = ${to}`.pipe(Effect.orDie)
        if (both.length === 0) return null
        const peer = yield* reachable(me, to)
        if (peer === undefined) return null

        const match = yield* makeMatch(me, to, null)
        if (match === undefined || !canOpen(match, now)) return null
        // A note is about to open this chat. Only its sender has the words for it.
        if (match.note_id !== null && match.opened_at === null) return null
        const { endsAt } = yield* chatsOf.open({ id: match.chat_id, people: [me, peer] })
        yield* opened(match)
        return { id: match.chat_id, peer, photo: null, about: null, endsAt }
      })

      const sendNote = Effect.fn("Likes.sendNote")(function* (
        me: Person,
        to: UserId,
        { id, text }: { readonly id: MessageId; readonly text: string },
      ) {
        const refuse = (reason: NoteRefused["reason"]) => Effect.fail(new NoteRefused({ reason }))
        const missing = yield* missingIn(me)
        if (missing !== null) return yield* refuse(missing)
        const now = yield* Clock.currentTimeMillis
        const pauses = yield* sql`
          SELECT 1 FROM decisions WHERE about_id = ${me.id} AND measure = 'noMessages'
            AND paused_until > ${now}`.pipe(Effect.orDie)
        if (pauses.length > 0) return yield* refuse("quiet")
        const shown = yield* sql`
          SELECT 1 FROM feed WHERE user_id = ${me.id} AND shown_id = ${to}
            AND added_at > ${now - SHOWN_FOR}
            AND NOT ${onlyByLikes(sql, me.id, sql`shown_id`)}`.pipe(Effect.orDie)
        const peer = shown.length === 0 ? undefined : yield* reachable(me, to)
        if (peer === undefined) return yield* refuse("notPossible")

        // The phone makes up the id, so it must not work for a second person.
        const noteId = `${id}:${to}`
        const isTaken = (match: typeof Match.Type | undefined) =>
          match !== undefined && (match.note_id !== noteId || !canOpen(match, now))
        if (isTaken(yield* matchOf(me, to))) return yield* refuse("notPossible")
        if (!(yield* purse.pay(me.id, noteId))) return yield* refuse("noDiamonds")
        const match = yield* makeMatch(me, to, noteId)
        if (match === undefined || isTaken(match)) {
          // The other person was faster, by a moment.
          yield* purse.giveBack(noteId)
          return yield* refuse("notPossible")
        }
        // If this fails, the phone sends the same note again, or `Purse.cleanUp` pays it back.
        yield* chatsOf.open({
          id: match.chat_id,
          people: [me, peer],
          note: { id, from: me.id, text },
        })
        yield* opened(match)
        return match.chat_id
      })

      return Likes.of({ like, sendNote })
    }),
  )
}
