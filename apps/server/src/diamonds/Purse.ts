import { type Diamonds, PACKS, type Purchase, PurchaseRefused, UserId } from "@tact/api"
import { Clock, Context, Duration, Effect, Layer, Schema } from "effect"
import { SqlClient } from "effect/sql"
import { type Paid, Store, type StoreNews } from "./Store.ts"

/** For so long a note that did not go out can be sent again without paying twice. */
export const RETRY_NOTE_FOR = Duration.hours(1)

const decodeBalance = Schema.decodeUnknownEffect(
  Schema.Array(Schema.Struct({ balance: Schema.Int })),
)

const decodeRefunds = Schema.decodeUnknownEffect(
  Schema.Array(Schema.Struct({ id: Schema.String, buyer: Schema.NullOr(UserId) })),
)

/** Everyone's diamonds. Only this decides how many someone has. */
export class Purse extends Context.Service<
  Purse,
  {
    readonly look: (id: UserId) => Effect.Effect<Diamonds>
    readonly buy: (id: UserId, purchase: Purchase) => Effect.Effect<Diamonds, PurchaseRefused>
    /** Does what a store tells by itself. Hearing the same again changes nothing. */
    readonly hear: (news: StoreNews) => Effect.Effect<void>
    /** Asks Google whose money went back, and takes those diamonds back. */
    readonly askForRefunds: Effect.Effect<void>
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
        return { balance: row?.balance ?? 0, shop: store.shop, playStore: store.playStore }
      })

      /** False when it can't count: the account is gone, or the money went back before. */
      const give = Effect.fnUntraced(function* (buyer: UserId, { id, pack }: Paid) {
        const now = yield* Clock.currentTimeMillis
        yield* sql`
          INSERT INTO diamonds (why, id, user_id, amount, changed_at)
          SELECT 'bought', ${id}, ${buyer}, ${PACKS[pack]}, ${now}
          WHERE EXISTS (SELECT 1 FROM "user" WHERE id = ${buyer})
            AND NOT EXISTS (SELECT 1 FROM diamonds WHERE why = 'refunded' AND id = ${id})
          ON CONFLICT (why, id) DO NOTHING`
        const given = yield* sql`SELECT 1 FROM diamonds WHERE why = 'bought' AND id = ${id}`
        return given.length > 0
      }, Effect.orDie)

      /** Takes back what is left of the pack. Nobody goes below zero for a note that is sent. */
      const takeBack = Effect.fnUntraced(function* (buyer: UserId, id: string) {
        const now = yield* Clock.currentTimeMillis
        // Also when we never heard of the purchase, so that it can't count after this.
        yield* sql`
          INSERT INTO diamonds (why, id, user_id, amount, changed_at)
          SELECT 'refunded', ${id}, ${buyer}, -MAX(0, MIN(
            COALESCE((SELECT amount FROM diamonds WHERE why = 'bought' AND id = ${id}), 0),
            COALESCE((SELECT SUM(amount) FROM diamonds WHERE user_id = ${buyer}), 0)
          )), ${now}
          WHERE EXISTS (SELECT 1 FROM "user" WHERE id = ${buyer})
          ON CONFLICT (why, id) DO NOTHING`
      }, Effect.orDie)

      return Purse.of({
        look,
        buy: Effect.fn("Purse.buy")(function* (id, purchase) {
          const paid = yield* store.check(purchase)
          const counts = yield* give(paid.buyer ?? id, paid)
          if (!counts) return yield* new PurchaseRefused({ reason: "void" })
          if (paid.finish !== undefined) yield* paid.finish
          return yield* look(id)
        }),
        hear: Effect.fn("Purse.hear")(function* ({ kind, paid }) {
          if (kind === "refunded") return yield* takeBack(paid.buyer, paid.id)
          if (kind === "refundTakenBack") {
            yield* sql`DELETE FROM diamonds WHERE why = 'refunded' AND id = ${paid.id}`.pipe(
              Effect.orDie,
            )
          }
          yield* give(paid.buyer, paid)
        }),
        askForRefunds: Effect.gen(function* () {
          if (store.google === null) return
          const ids = JSON.stringify(yield* store.google.refunded)
          const news = yield* sql`
            SELECT value AS id, (SELECT user_id FROM diamonds WHERE why = 'bought' AND id = value)
              AS buyer
            FROM json_each(${ids})
            WHERE value NOT IN (SELECT id FROM diamonds WHERE why = 'refunded')`.pipe(
            Effect.flatMap(decodeRefunds),
          )
          for (const { id, buyer } of news) {
            // Also when the purchase never reached us, so that it can't count after this.
            const payer = buyer ?? (yield* store.google.buyerOf(id))
            if (payer !== null) yield* takeBack(payer, id)
          }
        }).pipe(Effect.orDie, Effect.withSpan("Purse.askForRefunds")),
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
