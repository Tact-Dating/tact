import * as Cloudflare from "@alchemy.run/cloudflare"
import { TactRpcs } from "@tact/api"
import { Effect, Layer } from "effect"
import { RpcSerialization, RpcServer } from "effect/rpc"
import { CHAT_LIFETIME } from "./chat/ChatRoom.ts"
import { tactChat } from "./chat/TactChat.ts"
import { makeFetch, TactHandlers } from "./routes.ts"
import { AuthenticationLive, Sessions } from "./Sessions.ts"

/** The server that gets deployed. It must never import from ./dev or @tact/api/dev. */
export default Cloudflare.Worker(
  "api",
  { main: import.meta.url },
  Effect.gen(function* () {
    const { directory, fetch } = yield* makeFetch
    const services = Layer.mergeAll(
      TactHandlers,
      AuthenticationLive,
      RpcSerialization.layerJson,
    ).pipe(Layer.provide(directory), Layer.provideMerge(Sessions.closed))
    // The RPC server is built for each request. One shared between requests would
    // stay broken if the request that started it was cancelled.
    const rpc = Effect.flatten(RpcServer.toHttpEffect(TactRpcs))
    return { fetch: fetch(rpc).pipe(Effect.provide(services)) }
  }).pipe(
    Effect.provide(tactChat(CHAT_LIFETIME)),
    Effect.provide(Cloudflare.D1.QueryDatabaseBinding),
  ),
)
