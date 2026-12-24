import * as Cloudflare from "@alchemy.run/cloudflare"
import * as Alchemy from "alchemy"
import { AlchemyContext } from "alchemy/AlchemyContext"
import { Effect } from "effect"
import { Database } from "./src/Database.ts"
import { STACK_NAME } from "./src/region.ts"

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
