import {
  type ChatId,
  Language,
  messageLines,
  Notify,
  nameIn,
  PushAddress,
  type UserId,
} from "@tact/api"
import { Clock, Context, Effect, Layer, Schema } from "effect"
import { SqlClient } from "effect/sql"
import { PushService } from "./PushService.ts"

const decodePhones = Schema.decodeUnknownEffect(
  Schema.Array(
    Schema.Struct({
      platform: PushAddress.fields.platform,
      token: Schema.String,
      language: Language,
      notify: Notify,
      name: Schema.String,
    }),
  ),
)

/** Tells people on their phones that someone wrote, the way they chose. */
export class Pushes extends Context.Service<
  Pushes,
  {
    /** Never fails. A phone that wasn't told finds out when the app is opened. */
    readonly newMessage: (to: UserId, chat: ChatId) => Effect.Effect<void>
  }
>()("@tact/server/Pushes") {
  static readonly layer = Layer.effect(
    Pushes,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      const service = yield* PushService
      return Pushes.of({
        newMessage: Effect.fn("Pushes.newMessage")(
          function* (to, chat) {
            const now = new Date(yield* Clock.currentTimeMillis).toISOString()
            // Whoever can't open their chats right now isn't told about them either.
            const phones = yield* sql`
              SELECT platform, push_addresses.token, push_addresses.language, notify,
                CASE person_a WHEN ${to} THEN name_b ELSE name_a END AS name
              FROM push_addresses
              JOIN "session" ON "session"."id" = session_id
              JOIN profiles ON profiles.user_id = "session"."userId"
              JOIN face_checks ON face_checks.user_id = profiles.user_id
              JOIN chats ON chats.id = ${chat}
              WHERE "session"."userId" = ${to} AND "session"."expiresAt" > ${now}
                AND notify <> 'nothing' AND closed_by IS NULL
                AND passed_at IS NOT NULL AND asked_again_at IS NULL
                AND EXISTS (SELECT 1 FROM consents WHERE consents.user_id = profiles.user_id
                  AND about = 'matching' AND withdrawn_at IS NULL)`.pipe(
              Effect.flatMap(decodePhones),
            )
            yield* Effect.forEach(
              phones,
              ({ notify, name, language, ...phone }) =>
                Effect.gen(function* () {
                  const lines = messageLines[language]
                  const line =
                    notify === "withName" ? lines.withName(nameIn(language, name)) : lines.onlyNew
                  if ((yield* service.send(phone, line)) !== "gone") return
                  yield* sql`DELETE FROM push_addresses WHERE token = ${phone.token}`
                }),
              { concurrency: 3, discard: true },
            )
          },
          Effect.catchCause((cause) => Effect.logError("Nobody was told of a message", cause)),
        ),
      })
    }),
  )
}
