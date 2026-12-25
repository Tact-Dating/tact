import { SqliteClient } from "@effect/sql-sqlite-node"
import { assert, it } from "@effect/vitest"
import type { WhoLooks } from "@tact/api/moderation"
import { RuntimeContext } from "alchemy/RuntimeContext"
import { Context, Effect, Layer } from "effect"
import { SqlClient } from "effect/sql"
import {
  type AiTools,
  aiLook,
  type Question,
  readAnswer,
  stillsOf,
} from "../src/profiles/aiLook.ts"
import { orUnsure, PhotoCheck } from "../src/profiles/PhotoCheck.ts"

const picture = Uint8Array.of(1)
// Nothing here runs at Cloudflare.
const noRuntime = Context.make(RuntimeContext, {} as RuntimeContext["Service"])

/** An AI that always says the same. */
const saying = (text: string, asked: Array<Question> = []) =>
  aiLook<never>({
    ask: (question) => Effect.sync(() => ({ text, tokens: asked.push(question) })),
    still: (_, second) => Effect.succeed(Uint8Array.of(second)),
  } satisfies AiTools<never>)

const build = <E, R>(layer: Layer.Layer<PhotoCheck, E, R>) =>
  Effect.map(Layer.build(layer), (services) => Context.get(services, PhotoCheck))

it.effect("moderators of a test server choose who looks", () =>
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient
    yield* sql`CREATE TABLE test_settings (name TEXT PRIMARY KEY, value TEXT NOT NULL)`
    const check = yield* build(PhotoCheck.standIn(saying("ADULT REVEALING")))
    const withoutAi = yield* build(PhotoCheck.standIn(null))
    const both = (from: typeof check) => Effect.all([from.look(picture), from.watch(picture, 8)])
    const choose = (who: WhoLooks) => check.standIn?.set(who) ?? Effect.void

    assert.deepStrictEqual(yield* both(check), ["shown", "shown"])
    yield* choose("ai")
    assert.deepStrictEqual(yield* both(check), ["blurred", "blurred"])
    assert.deepStrictEqual(yield* both(withoutAi), ["checking", "checking"])
    yield* choose("moderators")
    assert.deepStrictEqual(yield* both(check), ["checking", "checking"])
    yield* choose("nobody")
    assert.deepStrictEqual(yield* both(check), ["shown", "shown"])
  }).pipe(
    Effect.scoped,
    Effect.provideContext(noRuntime),
    Effect.provide(SqliteClient.layer({ filename: ":memory:" })),
  ),
)

it.effect("the AI decides clear cases, and moderators get the rest", () =>
  Effect.gen(function* () {
    const verdictOn = (said: string) =>
      Effect.flatMap(build(PhotoCheck.withAi(saying(said))), (check) => check.look(picture))
    assert.strictEqual(yield* verdictOn("ADULT FINE"), "shown")
    assert.strictEqual(yield* verdictOn(" adult revealing.\n"), "blurred")
    assert.strictEqual(yield* verdictOn("ADULT NUDE"), "refused")
    assert.strictEqual(yield* verdictOn("YOUNG NUDE"), "checking")
    assert.strictEqual(yield* verdictOn("YOUNG FINE"), "checking")
    assert.strictEqual(yield* verdictOn("ADULT UNSURE"), "checking")
  }).pipe(Effect.scoped, Effect.provideContext(noRuntime)),
)

it("an answer with anything else in it counts as unsure", () => {
  for (const text of ["", "FINE", "ADULT", "ADULT FINE or NUDE", "ADULT toString", "FINE ADULT"]) {
    assert.strictEqual(readAnswer(text).verdict, "checking", text)
  }
})

it.effect("the AI sees moments from the whole video in one question", () =>
  Effect.gen(function* () {
    const asked: Array<Question> = []
    yield* saying("ADULT FINE", asked).watch(picture, 30)
    assert.deepStrictEqual(
      asked.map(({ jpegs }) => jpegs.map(([second]) => second)),
      [[2, 7, 12, 17, 22, 27]],
    )
    assert.deepStrictEqual(stillsOf(1), [0])
    assert.deepStrictEqual(stillsOf(8), [1, 4, 6])
    assert.strictEqual(stillsOf(60).length, 8)
  }),
)

it.effect("a check that breaks leaves it to a moderator", () =>
  Effect.gen(function* () {
    assert.strictEqual(yield* orUnsure(Effect.die("no answer")), "checking")
    assert.strictEqual(yield* orUnsure(Effect.succeed("refused")), "refused")
  }),
)
