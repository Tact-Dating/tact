import { Notify, type PushAddress, type UserId } from "@tact/api"
import { Context, Effect, Layer, Schema } from "effect"
import { SqlClient } from "effect/sql"

const decodeNotify = Schema.decodeUnknownEffect(Schema.Array(Schema.Struct({ notify: Notify })))

/** What someone wants to hear about while the app is closed, and on which phones. */
export class Notifications extends Context.Service<
  Notifications,
  {
    readonly notify: (id: UserId) => Effect.Effect<Notify>
    readonly setNotify: (id: UserId, notify: Notify) => Effect.Effect<void>
    /** Belongs to one sign-in and goes with it. */
    readonly setAddress: (sessionId: string, address: PushAddress) => Effect.Effect<void>
  }
>()("@tact/server/Notifications") {
  static readonly layer = Layer.effect(
    Notifications,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      return Notifications.of({
        notify: Effect.fn("Notifications.notify")(function* (id) {
          const [row] = yield* sql`SELECT notify FROM profiles WHERE user_id = ${id}`.pipe(
            Effect.flatMap(decodeNotify),
            Effect.orDie,
          )
          return row?.notify ?? "onlyNew"
        }),
        setNotify: Effect.fn("Notifications.setNotify")(function* (id, notify) {
          yield* sql`UPDATE profiles SET notify = ${notify} WHERE user_id = ${id}`.pipe(
            Effect.orDie,
          )
        }),
        setAddress: Effect.fn("Notifications.setAddress")(function* (sessionId, address) {
          // Also takes the phone away from whoever was signed in on it before.
          yield* sql`
            INSERT OR REPLACE INTO push_addresses (session_id, platform, token, language)
            VALUES (${sessionId}, ${address.platform}, ${address.token}, ${address.language})`.pipe(
            Effect.orDie,
          )
        }),
      })
    }),
  )
}
