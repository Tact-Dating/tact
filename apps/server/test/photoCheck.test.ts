import { SqliteClient } from "@effect/sql-sqlite-node"
import { assert, it } from "@effect/vitest"
import { PhotoId } from "@tact/api"
import type { WhoLooks } from "@tact/api/moderation"
import { RuntimeContext } from "alchemy/RuntimeContext"
import { Context, Effect, Fiber, Layer } from "effect"
import { SqlClient } from "effect/sql"
import { TestClock } from "effect/testing"
import {
  type AiTools,
  aiLook,
  type Question,
  readAnswer,
  stillsOf,
} from "../src/profiles/aiLook.ts"
import { orUnsure, PhotoCheck } from "../src/profiles/PhotoCheck.ts"
import { startFeed } from "./startFeed.ts"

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
    yield* sql`CREATE TABLE ai_opinions (photo_id TEXT PRIMARY KEY, is_video, said, verdict, asked_at)`
    const check = yield* build(PhotoCheck.standIn(saying("ADULT REVEALING")))
    const withoutAi = yield* build(PhotoCheck.standIn(null))
    const both = (from: typeof check) =>
      Effect.all([from.look("a", picture), from.watch("b", picture, 8)])
    const choose = (who: WhoLooks) => check.standIn?.set(who) ?? Effect.void

    // Before anyone has chosen.
    assert.deepStrictEqual(yield* both(check), ["blurred", "blurred"])
    assert.deepStrictEqual(yield* both(withoutAi), ["shown", "shown"])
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
      Effect.flatMap(build(PhotoCheck.withAi(saying(said))), (check) => check.look("a", picture))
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

it.effect("the AI decides, and a moderator can look again without knowing its answer", () =>
  Effect.gen(function* () {
    const { marek, moderation, photos, sql } = yield* startFeed
    const [photo] = yield* photos.listFor(marek.id, "owner")
    const there = photo?.id ?? PhotoId.make(crypto.randomUUID())
    const build = (ai: ReturnType<typeof saying>) =>
      Effect.map(Layer.build(PhotoCheck.standIn(ai)), (all) => Context.get(all, PhotoCheck)).pipe(
        Effect.provideService(SqlClient.SqlClient, sql),
      )
    const { standIn } = yield* build(saying(""))
    assert(standIn !== null)
    const { compare, results } = standIn.opinions
    const looksAt = Effect.fnUntraced(function* (
      said: string,
      verdict: string,
      id = crypto.randomUUID() as string,
    ) {
      const check = yield* build(saying(said))
      assert.strictEqual(yield* check.look(id, picture), verdict)
      return PhotoId.make(id)
    })

    const fine = yield* looksAt("ADULT FINE", "shown")
    const nude = yield* looksAt("ADULT FINE", "shown", there)
    const beach = yield* looksAt("ADULT NUDE", "refused")
    const young = yield* looksAt("YOUNG FINE", "checking")
    yield* looksAt("ADULT NUDE", "refused", there)
    const broken = yield* build(
      aiLook<never>({ ask: () => Effect.never, still: () => Effect.never }),
    )
    const slow = yield* Effect.forkChild(orUnsure(broken.watch("slow", picture, 8)))
    yield* TestClock.adjust("18 seconds")
    assert.strictEqual(yield* Fiber.join(slow), "checking")
    const none = { same: 0, tooMild: 0, tooStrict: 0, unsure: 0 }
    // The others are not on a profile.
    assert.deepStrictEqual(yield* results, { counts: none, toCompare: [there], apart: [] })
    assert.strictEqual((yield* moderation.openPhoto("Ola", there)).about, marek.id)

    assert.deepStrictEqual(yield* compare("Ola", fine, "shown"), {
      said: "ADULT FINE",
      verdict: "shown",
    })
    yield* compare("Ola", beach, "blurred")
    yield* compare("Ola", nude, "refused")
    yield* compare("Ola", young, "shown")
    // Decided again, or never seen by the AI.
    assert.isNull(yield* compare("Ewa", nude, "shown"))
    assert.isNull(yield* compare("Ola", PhotoId.make(crypto.randomUUID()), "shown"))
    const { counts, toCompare, apart } = yield* results
    assert.deepStrictEqual(toCompare, [])
    assert.deepStrictEqual(counts, { same: 1, tooMild: 1, tooStrict: 1, unsure: 1 })
    assert.deepStrictEqual(
      apart.map(({ id, how, isThere }) => [id, how, isThere]),
      [
        [nude, "tooMild", true],
        [beach, "tooStrict", false],
        [young, "unsure", false],
      ],
    )
    assert.deepInclude(apart[0], { person: "refused", verdict: "shown", decidedBy: "Ola" })

    yield* TestClock.adjust("90 days")
    yield* moderation.cleanUp
    assert.deepStrictEqual((yield* results).counts, none)
  }).pipe(Effect.scoped, Effect.provideContext(noRuntime)),
)
