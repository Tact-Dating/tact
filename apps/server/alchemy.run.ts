import * as Cloudflare from "@alchemy.run/cloudflare"
import * as Alchemy from "alchemy"
import { AlchemyContext } from "alchemy/AlchemyContext"
import { Effect } from "effect"
import { Database } from "./src/Database.ts"

/**
 * Alchemy starts every resource name with the stack's name, so this one line
 * gives them all the "tact-" prefix. Don't pass `name` to a resource: that
 * replaces the generated name, prefix included.
 */
const STACK_NAME = "tact"

export default Alchemy.Stack(
  STACK_NAME,
  { providers: Cloudflare.providers(), state: Alchemy.localState() },
  Effect.gen(function* () {
    const { dev } = yield* AlchemyContext
    const worker = yield* Effect.promise(() =>
      dev ? import("./src/dev/worker.ts") : import("./src/worker.ts"),
    )
    const database = yield* Database
    const api = yield* worker.default
    return { url: api.url, workerName: api.workerName, databaseName: database.databaseName }
  }),
)
