import { SqliteClient } from "@effect/sql-sqlite-node"
import { assert, it } from "@effect/vitest"
import { Context, Effect, Layer } from "effect"
import { SqlClient } from "effect/sql"
import { orUnsure, PhotoCheck } from "../src/profiles/PhotoCheck.ts"

it.effect("the stand-in shows everything until moderators want to look themselves", () =>
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient
    yield* sql`CREATE TABLE test_settings (name TEXT PRIMARY KEY, value TEXT NOT NULL)`
    const check = Context.get(yield* Layer.build(PhotoCheck.standIn), PhotoCheck)
    const both = Effect.all([check.look(Uint8Array.of(1)), check.watch(Uint8Array.of(1))])
    assert.deepStrictEqual(yield* both, ["shown", "shown"])
    yield* check.byHand?.set(true) ?? Effect.void
    assert.deepStrictEqual(yield* both, ["checking", "checking"])
    yield* check.byHand?.set(false) ?? Effect.void
    assert.deepStrictEqual(yield* both, ["shown", "shown"])
  }).pipe(Effect.scoped, Effect.provide(SqliteClient.layer({ filename: ":memory:" }))),
)

it.effect("a check that breaks leaves it to a moderator", () =>
  Effect.gen(function* () {
    assert.strictEqual(yield* orUnsure(Effect.die("no answer")), "checking")
    assert.strictEqual(yield* orUnsure(Effect.succeed("refused")), "refused")
  }),
)
