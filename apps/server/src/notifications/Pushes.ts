import { ChatId, Language, messageLines, Notify, nameIn, PushAddress, UserId } from "@tact/api"
import { Clock, Context, Effect, Layer, Schema } from "effect"
import { SqlClient } from "effect/sql"
import { DateNews, dateLine } from "./dateNews.ts"
import { PushService } from "./PushService.ts"

/** One phone that Apple or Google didn't take the notification for. */
export const LateNotification = Schema.Struct({
  to: UserId,
  chat: ChatId,
  /** The sign-in that the phone belongs to. */
  sessionId: Schema.String,
  /** Null when it is about a message. */
  date: Schema.NullOr(DateNews).pipe(Schema.withDecodingDefaultKey(Effect.succeed(null))),
})
export type LateNotification = typeof LateNotification.Type

const decodePhones = Schema.decodeUnknownEffect(
  Schema.Array(
    Schema.Struct({
      sessionId: Schema.String,
      platform: PushAddress.fields.platform,
      token: Schema.String,
      language: Language,
      notify: Notify,
      /** Null when the chat is over. */
      name: Schema.NullOr(Schema.String),
    }),
  ),
)

/** Tells people on their phones that someone wrote, the way they chose, and about their dates. */
export class Pushes extends Context.Service<
  Pushes,
  {
    /** Never fails. Answers with the phones that are worth another try. */
    readonly newMessage: (
      to: UserId,
      chat: ChatId,
    ) => Effect.Effect<ReadonlyArray<LateNotification>>
    /** The same for a date, also when the chat is over. Says nothing once it has begun. */
    readonly aboutDate: (
      to: UserId,
      chat: ChatId,
      date: DateNews,
    ) => Effect.Effect<ReadonlyArray<LateNotification>>
    /** Never fails. False when the phone is worth yet another try. */
    readonly again: (late: LateNotification) => Effect.Effect<boolean>
  }
>()("@tact/server/Pushes") {
  static readonly layer = Layer.effect(
    Pushes,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      const service = yield* PushService

      /** Looks everything up anew, because a lot can change until another try. */
      const tell = Effect.fnUntraced(function* (
        to: UserId,
        chat: ChatId,
        date: DateNews | null,
        only?: string,
      ) {
        const at = yield* Clock.currentTimeMillis
        if (date !== null && at >= date.startsAt) return []
        const now = new Date(at).toISOString()
        // Whoever can't open their chats right now isn't told about them either. And whoever
        // has blocked someone knows that there is no date.
        const phones = yield* sql`
          SELECT session_id AS "sessionId", platform, push_addresses.token,
            push_addresses.language, notify,
            CASE person_a WHEN ${to} THEN name_b ELSE name_a END AS name
          FROM push_addresses
          JOIN "session" ON "session"."id" = session_id
          JOIN profiles ON profiles.user_id = "session"."userId"
          JOIN face_checks ON face_checks.user_id = profiles.user_id
          LEFT JOIN chats ON chats.id = ${chat}
          WHERE "session"."userId" = ${to} AND "session"."expiresAt" > ${now}
            AND notify <> 'nothing' AND closed_by IS NULL
            AND passed_at IS NOT NULL AND asked_again_at IS NULL
            AND EXISTS (SELECT 1 FROM consents WHERE consents.user_id = profiles.user_id
              AND about = 'matching' AND withdrawn_at IS NULL)
            AND NOT EXISTS (SELECT 1 FROM blocks
              WHERE blocks.user_id = ${to} AND blocked_id = ${date?.other ?? null})`.pipe(
          Effect.flatMap(decodePhones),
        )
        const results = yield* Effect.forEach(
          phones.filter(({ sessionId }) => only === undefined || sessionId === only),
          ({ sessionId, notify, name, language, ...phone }) =>
            Effect.gen(function* () {
              if (date === null && name === null) return []
              const lines = messageLines[language]
              const result = yield* date !== null
                ? service.send(phone, dateLine(language, date, at), date)
                : service.send(
                    phone,
                    notify === "withName" && name !== null
                      ? lines.withName(nameIn(language, name))
                      : lines.onlyNew,
                  )
              if (result === "gone") {
                yield* sql`DELETE FROM push_addresses WHERE token = ${phone.token}`
              }
              return result === "failed" ? [{ to, chat, sessionId, date }] : []
            }),
          { concurrency: 3 },
        )
        return results.flat()
      })

      return Pushes.of({
        newMessage: Effect.fn("Pushes.newMessage")(
          function* (to, chat) {
            return yield* tell(to, chat, null)
          },
          Effect.catchCause((cause) =>
            Effect.as(Effect.logError("Nobody was told of a message", cause), []),
          ),
        ),
        aboutDate: Effect.fn("Pushes.aboutDate")(
          function* (to, chat, date) {
            return yield* tell(to, chat, date)
          },
          Effect.catchCause((cause) =>
            Effect.as(Effect.logError("Nobody was told about a date", cause), []),
          ),
        ),
        again: Effect.fn("Pushes.again")(
          function* ({ to, chat, sessionId, date }) {
            return (yield* tell(to, chat, date, sessionId)).length === 0
          },
          Effect.catchCause((cause) =>
            Effect.as(Effect.logError("A phone was not told on another try", cause), false),
          ),
        ),
      })
    }),
  )
}
