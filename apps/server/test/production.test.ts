import { evalStack } from "alchemy/EvalStack"
import { Effect, Exit } from "effect"
import { afterAll, beforeAll, expect, it } from "vitest"
import Stack from "../alchemy.run.ts"
import { refuseWrongSettings } from "../src/production.ts"

const KEYS = `1:${btoa("k".repeat(32))}`

beforeAll(() => {
  process.env.TACT_AUTH_SECRET = "a-secret-that-is-only-used-in-these-tests"
  process.env.TACT_CHAT_COPY_KEYS = KEYS
})
afterAll(() => {
  delete process.env.TACT_AUTH_SECRET
  delete process.env.TACT_CHAT_COPY_KEYS
})

/** Only reads the stack, so it needs none of the services that a deploy has. */
const withoutDeploy = <A, E, R>(effect: Effect.Effect<A, E, R>) => effect as Effect.Effect<A, E>

const policies = (stage: string) => {
  const read = evalStack(
    Stack,
    ({ resources }) =>
      Effect.succeed(
        Object.fromEntries(
          Object.entries(resources).map(([name, { RemovalPolicy }]) => [name, RemovalPolicy]),
        ),
      ),
    { stage, dev: true },
  )
  return Effect.runPromise(withoutDeploy(read))
}

it("protects the database, the chats and the photos of real people", async () => {
  expect(await policies("prod")).toMatchObject({
    database: "protect",
    media: "protect",
    "chat-copies": "protect",
    api: "protect",
  })
  expect(await policies("test")).toMatchObject({
    database: "destroy",
    media: "destroy",
    "chat-copies": "destroy",
    api: "destroy",
  })
})

it("refuses help for testers where real people are, and a deploy without the key of copies", async () => {
  const deploys = async (stage: string, env: Record<string, string>) => {
    const check = evalStack(Stack, () => refuseWrongSettings(env), { stage, dev: true })
    return Exit.isSuccess(await Effect.runPromiseExit(withoutDeploy(check)))
  }
  expect(await deploys("prod", { TACT_CHAT_COPY_KEYS: KEYS, TACT_TEST_NUMBERS: "yes" })).toBe(false)
  expect(await deploys("prod", { TACT_CHAT_COPY_KEYS: KEYS })).toBe(true)
  expect(await deploys("prod", { TACT_CHAT_COPY_KEYS: KEYS, TACT_FEED_SCORE: "yes" })).toBe(true)
  expect(await deploys("prod", { TACT_CHAT_COPY_KEYS: KEYS, TACT_FEED_SCORE: "trial" })).toBe(false)
  expect(await deploys("prod", {})).toBe(false)
  expect(await deploys("test", { TACT_TEST_NUMBERS: "yes" })).toBe(true)
})
