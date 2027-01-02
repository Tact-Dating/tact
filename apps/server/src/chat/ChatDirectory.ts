import {
  type ChatCommand,
  ChatId,
  ChatStatus,
  type ChatSummary,
  ENDED_CHATS_STAY,
  type EndedChat,
  type MessageId,
  type Person,
  RESTS_FOR,
  UserId,
} from "@tact/api"
import { Clock, Context, Duration, Effect, Layer, Schema } from "effect"
import { SqlClient, type Statement } from "effect/sql"
import type { CopiedMessage, NewChatClip, NewChatPhoto } from "./ChatRoom.ts"

/** How many left chats the clean-up ends at once. */
export const LEFT_AT_ONCE = 200

export interface NewChat {
  readonly id: ChatId
  readonly people: readonly [Person, Person]
  /** In milliseconds. Only the chats of the demo account are shorter than others. */
  readonly lifetime?: number
  /** The first message, when someone opened the chat with a diamond. */
  readonly note?: { readonly id: MessageId; readonly from: UserId; readonly text: string }
}

export interface ListedChat extends ChatSummary {
  /** This person opened it with a note, and the other one has not answered yet. */
  readonly unanswered: boolean
}

/** What one of the two does, as if their phone had asked for it. */
export type ChatStep = readonly [
  person: UserId,
  step:
    | Exclude<ChatCommand, { readonly _tag: "Older" }>
    | { readonly _tag: "Photo"; readonly photo: NewChatPhoto }
    | { readonly _tag: "Clip"; readonly clip: NewChatClip },
]

const ChatRow = Schema.Struct({
  id: ChatId,
  person_a: UserId,
  name_a: Schema.String,
  person_b: UserId,
  name_b: Schema.String,
  ends_at: Schema.NullOr(Schema.Int),
  note_from: Schema.NullOr(UserId),
})

const decodeIds = Schema.decodeUnknownEffect(Schema.Array(Schema.Struct({ id: ChatId })))
const decodeNoDates = Schema.decodeUnknownEffect(ChatStatus.fields.noDates)
const decodeAgreeing = Schema.decodeUnknownEffect(
  Schema.Array(
    Schema.Struct({
      id: UserId,
      agrees: Schema.BooleanFromBit,
      is_asked: Schema.BooleanFromBit,
      quiet_until: Schema.NullOr(Schema.Int),
    }),
  ),
)

/**
 * Whether two people can chat. "paused" means that one has withdrawn the consent. When it is
 * "stopped", a moderator waits for a new face check, and time doesn't count. "gone" means
 * that an account is deleted or closed, or one blocked the other. `quietUntil` means that one
 * can't write before that, after missed dates. Time doesn't count then either.
 */
export type Standing = "open" | "paused" | "stopped" | "gone" | { readonly quietUntil: number }

const decodeEnded = Schema.decodeUnknownEffect(
  Schema.Array(Schema.Struct({ other_id: UserId, name: Schema.String, ended_at: Schema.Int })),
)
const decodeRows = Schema.decodeUnknownEffect(Schema.Array(ChatRow))

/** The list of chats in D1, so a person can find theirs. Holds no messages. */
export class ChatDirectory extends Context.Service<
  ChatDirectory,
  {
    readonly add: (chat: NewChat, createdAt: number, endsAt: number) => Effect.Effect<void>
    readonly keep: (id: ChatId) => Effect.Effect<void>
    /** The end has moved, because of a date or because the time stood still. */
    readonly setEnd: (id: ChatId, endsAt: number) => Effect.Effect<void>
    /** One of the two said goodbye. The other one still sees the chat until `endsAt`. */
    readonly leave: (id: ChatId, by: UserId, endsAt: number) => Effect.Effect<void>
    /** The note that opened the chat has its answer. */
    readonly answer: (id: ChatId) => Effect.Effect<void>
    readonly remove: (id: ChatId) => Effect.Effect<void>
    /** A moderator has to look at a photo or round video before the other person sees it. */
    readonly askModerator: (id: ChatId, message: CopiedMessage) => Effect.Effect<void>
    readonly listFor: (userId: UserId) => Effect.Effect<ReadonlyArray<ListedChat>>
    /** Null unless the two can write to each other in a chat right now. */
    readonly openWith: (
      me: UserId,
      other: UserId,
    ) => Effect.Effect<Pick<ListedChat, "unanswered"> | null>
    /** Whose chat with this person is over, for as long as they can be reported. */
    readonly endedFor: (userId: UserId) => Effect.Effect<ReadonlyArray<EndedChat>>
    /** Forgets all of them after the time that we promise. */
    readonly forgetOld: Effect.Effect<void>
    /** All of their chats, or only those with one person. */
    readonly idsFor: (userId: UserId, only?: UserId) => Effect.Effect<ReadonlyArray<ChatId>>
    readonly standingOf: (people: readonly [Person, Person]) => Effect.Effect<Standing>
    /** Who of the two can't plan new dates, after cancelling too many. */
    readonly noDatesFor: (people: readonly [Person, Person]) => Effect.Effect<ChatStatus["noDates"]>
    /** Chats that are still listed although their standing is "gone", at most `LEFT_AT_ONCE`. */
    readonly leftBehind: Effect.Effect<ReadonlyArray<ChatId>>
  }
>()("@tact/server/ChatDirectory") {
  static readonly layer = Layer.effect(
    ChatDirectory,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient

      /** On a row of `chats`: one blocked the other, or a moderator closed an account. */
      const isOver = sql`(EXISTS (SELECT 1 FROM blocks
        WHERE (user_id = person_a AND blocked_id = person_b)
          OR (user_id = person_b AND blocked_id = person_a))
        OR EXISTS (SELECT 1 FROM profiles
          WHERE user_id IN (person_a, person_b) AND closed_by IS NOT NULL))`

      /** A deleted account can be reported for as long as there is a copy of its profile. */
      const canBeReported = (who: Statement.Fragment) => sql`(
        EXISTS (SELECT 1 FROM "user" WHERE "id" = ${who})
        OR EXISTS (SELECT 1 FROM profile_copies WHERE user_id = ${who}))`

      /** Notes for both that they can still report each other. Again, it changes only the time. */
      const noteEnded = Effect.fnUntraced(function* (id: ChatId) {
        const now = yield* Clock.currentTimeMillis
        const side = (me: string, other: string) => sql`
          SELECT ${sql(`person_${me}`)}, ${sql(`person_${other}`)}, ${sql(`name_${other}`)},
            note_from IS ${sql(`person_${me}`)}, left_by IS ${sql(`person_${other}`)}, ${now}
          FROM chats WHERE id = ${id}
            AND EXISTS (SELECT 1 FROM "user" WHERE "id" = ${sql(`person_${me}`)})
            AND ${canBeReported(sql`${sql(`person_${other}`)}`)}`
        yield* sql`
          INSERT INTO ended_chats (user_id, other_id, name, unanswered, was_left, ended_at)
          ${side("a", "b")} UNION ALL ${side("b", "a")}
          ON CONFLICT (user_id, other_id) DO UPDATE SET name = excluded.name,
            unanswered = excluded.unanswered, was_left = excluded.was_left,
            ended_at = excluded.ended_at`
      })

      /**
       * Lets the two match again after a rest, but not by what they chose before. Again, it
       * changes nothing: the rest counts from the goodbye, not from when that was read.
       */
      const startRest = Effect.fnUntraced(function* (id: ChatId) {
        const now = yield* Clock.currentTimeMillis
        yield* sql`
          UPDATE matches SET rests_until = (
            SELECT ${now} + IIF(left_by IS NULL AND ends_at <= ${now},
              ${Duration.toMillis(RESTS_FOR.ranOut)}, ${Duration.toMillis(RESTS_FOR.left)})
            FROM chats WHERE id = ${id})
          WHERE chat_id = ${id} AND rests_until IS NULL
            AND (person_a, person_b) = (
              SELECT MIN(person_a, person_b), MAX(person_a, person_b) FROM chats WHERE id = ${id})`
        const pair = sql`(SELECT person_a, person_b FROM chats WHERE id = ${id}
          UNION ALL SELECT person_b, person_a FROM chats WHERE id = ${id})`
        yield* sql`DELETE FROM likes WHERE (from_id, to_id) IN ${pair}`
        // Or the hello would keep them out of each other's feed until it is forgotten.
        yield* sql`
          DELETE FROM invited WHERE answer = 'hello' AND (user_id, inviter_id) IN ${pair}`
      })

      /** The files themselves are deleted by the chat. */
      const forgetFiles = (id: ChatId) => sql`DELETE FROM chat_files WHERE chat_id = ${id}`

      return ChatDirectory.of({
        add: ({ id, people: [a, b], note }, createdAt, endsAt) =>
          sql`INSERT INTO chats (id, person_a, name_a, person_b, name_b, created_at, ends_at, note_from)
              VALUES (${id}, ${a.id}, ${a.name}, ${b.id}, ${b.name}, ${createdAt}, ${endsAt},
                ${note?.from ?? null})
              ON CONFLICT (id) DO NOTHING`.pipe(Effect.asVoid, Effect.orDie),

        keep: (id) =>
          sql`UPDATE chats SET ends_at = NULL WHERE id = ${id}`.pipe(Effect.asVoid, Effect.orDie),

        setEnd: (id, endsAt) =>
          sql`UPDATE chats SET ends_at = ${endsAt} WHERE id = ${id} AND ends_at IS NOT NULL`.pipe(
            Effect.asVoid,
            Effect.orDie,
          ),

        leave: (id, by, endsAt) =>
          sql`UPDATE chats SET left_by = ${by}, ends_at = ${endsAt} WHERE id = ${id}`.pipe(
            Effect.andThen(noteEnded(id)),
            Effect.andThen(startRest(id)),
            Effect.andThen(forgetFiles(id)),
            Effect.asVoid,
            Effect.orDie,
          ),

        answer: (id) =>
          sql`UPDATE chats SET note_from = NULL WHERE id = ${id}`.pipe(Effect.asVoid, Effect.orDie),

        remove: (id) =>
          noteEnded(id).pipe(
            Effect.andThen(startRest(id)),
            Effect.andThen(forgetFiles(id)),
            Effect.andThen(sql`DELETE FROM chats WHERE id = ${id}`),
            Effect.asVoid,
            Effect.orDie,
          ),

        askModerator: (id, message) =>
          sql`INSERT INTO chat_files (id, chat_id, user_id, message, added_at)
              VALUES (${message.id}, ${id}, ${message.from}, ${JSON.stringify(message)},
                ${message.sentAt})
              ON CONFLICT (id) DO NOTHING`.pipe(Effect.asVoid, Effect.orDie),

        endedFor: Effect.fn("ChatDirectory.endedFor")(function* (userId) {
          const now = yield* Clock.currentTimeMillis
          // Not while the two have a chat again, or a goodbye that is not read yet.
          const rows = yield* sql`
            SELECT other_id, name, ended_at FROM ended_chats
            WHERE user_id = ${userId} AND ended_at > ${now - Duration.toMillis(ENDED_CHATS_STAY)}
              AND ${canBeReported(sql`other_id`)}
              AND NOT EXISTS (SELECT 1 FROM chats
                WHERE ((person_a = ${userId} AND person_b = other_id)
                    OR (person_b = ${userId} AND person_a = other_id))
                  AND (left_by IS NULL OR left_by <> ${userId})
                  AND (ends_at IS NULL OR ends_at > ${now}) AND NOT ${isOver})
            ORDER BY ended_at DESC`.pipe(Effect.flatMap(decodeEnded), Effect.orDie)
          return rows.map((row) => ({ id: row.other_id, name: row.name, endedAt: row.ended_at }))
        }),

        forgetOld: Effect.gen(function* () {
          const old = (yield* Clock.currentTimeMillis) - Duration.toMillis(ENDED_CHATS_STAY)
          yield* sql`
            DELETE FROM ended_chats
            WHERE ended_at <= ${old} OR NOT ${canBeReported(sql`other_id`)}`
        }).pipe(Effect.orDie, Effect.withSpan("ChatDirectory.forgetOld")),

        listFor: Effect.fn("ChatDirectory.listFor")(function* (userId) {
          const now = yield* Clock.currentTimeMillis
          const rows = yield* sql`
            SELECT id, person_a, name_a, person_b, name_b, ends_at, note_from FROM chats
            WHERE (person_a = ${userId} OR person_b = ${userId})
              AND (left_by IS NULL OR left_by <> ${userId})
              AND (ends_at IS NULL OR ends_at > ${now}) AND NOT ${isOver}
            ORDER BY created_at DESC`.pipe(Effect.flatMap(decodeRows), Effect.orDie)
          return rows.map((row) => ({
            id: row.id,
            peer:
              row.person_a === userId
                ? { id: row.person_b, name: row.name_b }
                : { id: row.person_a, name: row.name_a },
            photo: null,
            about: null,
            endsAt: row.ends_at,
            unanswered: row.note_from === userId,
          }))
        }),

        openWith: Effect.fn("ChatDirectory.openWith")(function* (me, other) {
          const now = yield* Clock.currentTimeMillis
          const rows = yield* sql`
            SELECT id, person_a, name_a, person_b, name_b, ends_at, note_from FROM chats
            WHERE ((person_a = ${me} AND person_b = ${other})
                OR (person_a = ${other} AND person_b = ${me}))
              AND left_by IS NULL
              AND (ends_at IS NULL OR ends_at > ${now}) AND NOT ${isOver}`.pipe(
            Effect.flatMap(decodeRows),
            Effect.orDie,
          )
          if (rows.length === 0) return null
          return { unanswered: rows.every((row) => row.note_from === me) }
        }),

        idsFor: (userId, only) =>
          sql`
            SELECT id FROM chats WHERE (person_a = ${userId} OR person_b = ${userId})
              ${only === undefined ? sql`` : sql`AND (person_a = ${only} OR person_b = ${only})`}`.pipe(
            Effect.flatMap(decodeIds),
            Effect.map((rows) => rows.map((row) => row.id)),
            Effect.orDie,
          ),

        standingOf: Effect.fn("ChatDirectory.standingOf")(function* ([a, b]) {
          const now = yield* Clock.currentTimeMillis
          const people = yield* sql`
            SELECT user_id AS id, EXISTS (SELECT 1 FROM consents
              WHERE consents.user_id = profiles.user_id AND about = 'matching'
                AND withdrawn_at IS NULL) AS agrees,
              EXISTS (SELECT 1 FROM face_checks WHERE face_checks.user_id = profiles.user_id
                AND asked_again_at IS NOT NULL) AS is_asked,
              (SELECT MAX(paused_until) FROM decisions
                WHERE about_id = profiles.user_id AND measure = 'noMessages'
                  AND paused_until > ${now}) AS quiet_until
            FROM profiles WHERE user_id IN (${a.id}, ${b.id}) AND closed_by IS NULL AND NOT EXISTS (
              SELECT 1 FROM blocks WHERE (blocks.user_id = ${a.id} AND blocked_id = ${b.id})
                OR (blocks.user_id = ${b.id} AND blocked_id = ${a.id}))`.pipe(
            Effect.flatMap(decodeAgreeing),
            Effect.orDie,
          )
          if (people.length < 2) return "gone"
          if (people.some((person) => person.is_asked)) return "stopped"
          if (!people.every((person) => person.agrees)) return "paused"
          const quietUntil = Math.max(...people.map((person) => person.quiet_until ?? 0))
          return quietUntil > 0 ? { quietUntil } : "open"
        }),

        noDatesFor: Effect.fn("ChatDirectory.noDatesFor")(function* ([a, b]) {
          const now = yield* Clock.currentTimeMillis
          return yield* sql`
            SELECT about_id AS "by", MAX(paused_until) AS until FROM decisions
            WHERE about_id IN (${a.id}, ${b.id}) AND measure = 'noDates' AND paused_until > ${now}
            GROUP BY about_id ORDER BY about_id`.pipe(Effect.flatMap(decodeNoDates), Effect.orDie)
        }),

        leftBehind: sql`
          SELECT id FROM chats WHERE person_a NOT IN (SELECT "id" FROM "user")
            OR person_b NOT IN (SELECT "id" FROM "user") OR ${isOver} LIMIT ${LEFT_AT_ONCE}`.pipe(
          Effect.flatMap(decodeIds),
          Effect.map((rows) => rows.map((row) => row.id)),
          Effect.orDie,
        ),
      })
    }),
  )
}
