import { evalStack } from "alchemy/EvalStack"
import { Effect, Exit } from "effect"
import { afterAll, beforeAll, expect, it } from "vitest"
import Stack from "../alchemy.run.ts"
import { refuseTestSettings } from "../src/production.ts"

beforeAll(() => {
  process.env.TACT_AUTH_SECRET = "a-secret-that-is-only-used-in-these-tests"
})
afterAll(() => {
  delete process.env.TACT_AUTH_SECRET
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
    api: "protect",
  })
  expect(await policies("test")).toMatchObject({
    database: "destroy",
    media: "destroy",
    api: "destroy",
  })
})

it("never puts help for testers where real people are", async () => {
  const deploys = async (stage: string, env: Record<string, string>) => {
    const check = evalStack(Stack, () => refuseTestSettings(env), { stage, dev: true })
    return Exit.isSuccess(await Effect.runPromiseExit(withoutDeploy(check)))
  }
  expect(await deploys("prod", { TACT_TEST_NUMBERS: "yes" })).toBe(false)
  expect(await deploys("prod", {})).toBe(true)
  expect(await deploys("test", { TACT_TEST_NUMBERS: "yes" })).toBe(true)
})
