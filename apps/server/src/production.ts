import * as RemovalPolicy from "alchemy/RemovalPolicy"
import { Stage } from "alchemy/Stage"
import { Effect } from "effect"

/** The stage with real people. Every other one can be thrown away. */
const PRODUCTION = "prod"

export const isProduction = Effect.map(Stage, (stage) => stage === PRODUCTION)

/** Makes Alchemy refuse to delete or replace this, or a kind of Durable Object in it. */
export const protectInProduction = RemovalPolicy.protect(isProduction)

/** Each of them is only safe among people who are testing. */
const ONLY_FOR_TESTS = ["TACT_TEST_NUMBERS", "TACT_PHOTO_CHECK_STAND_IN", "TACT_PURCHASE_STAND_IN"]

/** Without it nothing would complain, and ended chats would leave no copy for reports. */
const NEEDED = ["TACT_CHAT_COPY_KEYS"]

/** Stops a deploy to real people that would come with help for testers, or without what they need. */
export const refuseWrongSettings = (env: Readonly<Record<string, string | undefined>>) =>
  Effect.gen(function* () {
    if (!(yield* isProduction)) return
    const set = ONLY_FOR_TESTS.filter((name) => env[name])
    // It counts people who never agreed to that.
    if (env.TACT_FEED_SCORE === "trial") set.push("TACT_FEED_SCORE=trial")
    if (set.length > 0) yield* Effect.die(new Error(`Not where real people are: ${set.join(", ")}`))
    const missing = NEEDED.filter((name) => !env[name]?.trim())
    if (missing.length > 0) yield* Effect.die(new Error(`Real people need: ${missing.join(", ")}`))
  })
