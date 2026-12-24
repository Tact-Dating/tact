import { type Diamonds, PACKS, type Purchase, type PurchaseRefused, type UserId } from "@tact/api"
import { Clock, Context, Duration, Effect, Layer, Schema } from "effect"
import { SqlClient } from "effect/sql"
import { Store } from "./Store.ts"

/** For so long a note that did not go out can be sent again without paying twice. */
export const RETRY_NOTE_FOR = Duration.hours(1)

const decodeBalance = Schema.decodeUnknownEffect(
  Schema.Array(Schema.Struct({ balance: Schema.Int })),
)

/** Everyone's diamonds. Only this decides how many someone has. */
export class Purse extends Context.Service<
  Purse,
  {
    readonly look: (id: UserId) => Effect.Effect<Diamonds>
    readonly buy: (id: UserId, purchase: Purchase) => Effect.Effect<Diamonds, PurchaseRefused>
    /** Takes one diamond for a note, once for each `noteId`. False when there is none. */
    readonly pay: (id: UserId, noteId: string) => Effect.Effect<boolean>
    readonly giveBack: (noteId: string) => Effect.Effect<void>
    /** Forgets every change so far, and gives this many for free. For the demo account. */
    readonly startWith: (id: UserId, amount: number) => Effect.Effect<void>
    /** Gives diamonds back for notes that never opened a chat. */
    readonly cleanUp: Effect.Effect<void>
  }
>()("@tact/server/Purse") {
  static readonly layer = Layer.effect(
    Purse,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      const store = yield* Store

      const look = Effect.fn("Purse.look")(function* (id: UserId) {
        const [row] = yield* sql`
          SELECT COALESCE(SUM(amount), 0) AS balance FROM diamonds WHERE user_id = ${id}`.pipe(
          Effect.flatMap(decodeBalance),
          Effect.orDie,
        )
        return { balance: row?.balance ?? 0, shop: store.shop }
      })

      return Purse.of({
        look,
        buy: Effect.fn("Purse.buy")(function* (id, purchase) {
          const paid = yield* store.check(purchase)
          const now = yield* Clock.currentTimeMillis
          yield* sql`
            INSERT INTO diamonds (why, id, user_id, amount, changed_at)
            VALUES ('bought', ${paid.id}, ${id}, ${PACKS[paid.pack]}, ${now})
            ON CONFLICT (why, id) DO NOTHING`.pipe(Effect.orDie)
          return yield* look(id)
        }),
        pay: Effect.fn("Purse.pay")(function* (id, noteId) {
          const now = yield* Clock.currentTimeMillis
          // One statement, so that two notes at once can't spend the same diamond.
          yield* sql`
            INSERT INTO diamonds (why, id, user_id, amount, changed_at)
            SELECT 'note', ${noteId}, ${id}, -1, ${now}
            WHERE (SELECT COALESCE(SUM(amount), 0) FROM diamonds WHERE user_id = ${id}) >= 1
            ON CONFLICT (why, id) DO NOTHING`.pipe(Effect.orDie)
          const paid = yield* sql`
            SELECT 1 FROM diamonds WHERE why = 'note' AND id = ${noteId} AND user_id = ${id}
              AND changed_at > ${now - Duration.toMillis(RETRY_NOTE_FOR)}`.pipe(Effect.orDie)
          return paid.length > 0
        }),
        giveBack: (noteId) =>
          sql`DELETE FROM diamonds WHERE why = 'note' AND id = ${noteId}`.pipe(
            Effect.asVoid,
            Effect.orDie,
          ),
        startWith: Effect.fn("Purse.startWith")(function* (id, amount) {
          const now = yield* Clock.currentTimeMillis
          yield* sql`DELETE FROM diamonds WHERE user_id = ${id}`.pipe(Effect.orDie)
          yield* sql`
            INSERT INTO diamonds (why, id, user_id, amount, changed_at)
            VALUES ('demo', ${id}, ${id}, ${amount}, ${now})
            ON CONFLICT (why, id) DO NOTHING`.pipe(Effect.orDie)
        }),
        cleanUp: Effect.gen(function* () {
          const now = yield* Clock.currentTimeMillis
          const late = now - Duration.toMillis(RETRY_NOTE_FOR)
          yield* sql`
            DELETE FROM matches WHERE note_id IS NOT NULL AND opened_at IS NULL
              AND matched_at <= ${late} AND chat_id NOT IN (SELECT id FROM chats)`
          // Only of the last days: matches are forgotten later, and that is no reason.
          yield* sql`
            DELETE FROM diamonds WHERE why = 'note'
              AND changed_at <= ${late} AND changed_at > ${now - Duration.toMillis("2 days")}
              AND NOT EXISTS (SELECT 1 FROM matches WHERE note_id = diamonds.id)`
        }).pipe(Effect.orDie, Effect.withSpan("Purse.cleanUp")),
      })
    }),
  )
}
