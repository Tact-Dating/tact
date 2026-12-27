import * as Cloudflare from "@alchemy.run/cloudflare"
import * as Alchemy from "alchemy"
import { AlchemyContext } from "alchemy/AlchemyContext"
import { Effect, Layer } from "effect"
import { Database } from "./src/Database.ts"
import { moderationPage } from "./src/ModerationPage.ts"
import { PlaceBucket } from "./src/places/PlaceBucket.ts"
import { protectInProduction, refuseWrongSettings } from "./src/production.ts"
import { STACK_NAME, STATE_WORKER_NAME } from "./src/region.ts"
import { sitePage } from "./src/SitePage.ts"

/**
 * What Alchemy remembers about each resource. Every deploy has to find the same
 * memory, so it is kept in Cloudflare. Development keeps its own on this computer.
 */
const state = Layer.unwrap(
  Effect.map(AlchemyContext, ({ dev }) =>
    dev ? Alchemy.localState() : Cloudflare.state({ workerName: STATE_WORKER_NAME }),
  ),
)

export default Alchemy.Stack(
  STACK_NAME,
  { providers: Cloudflare.providers(), state },
  Effect.gen(function* () {
    const { dev } = yield* AlchemyContext
    const worker = yield* Effect.promise(() =>
      dev ? import("./src/dev/worker.ts") : import("./src/worker.ts"),
    )
    yield* refuseWrongSettings(process.env)
    const database = yield* Database
    const places = yield* PlaceBucket
    // It holds the chats.
    const api = yield* worker.default.pipe(protectInProduction)
    // In development, `pnpm moderation` shows the page.
    const page = dev ? undefined : yield* moderationPage(api)
    const site = (yield* Alchemy.Stage) === "test" ? yield* sitePage() : undefined
    return {
      url: api.url,
      moderationUrl: page?.url,
      siteUrl: site?.url,
      workerName: api.workerName,
      databaseName: database.databaseName,
      placesBucketName: places.bucketName,
    }
  }),
)
