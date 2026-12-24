import * as Cloudflare from "@alchemy.run/cloudflare"
import { ChatId, CurrentUser, Unauthorized } from "@tact/api"
import { DevRpcs, TEST_USERS, TestRpcs } from "@tact/api/dev"
import { Config, Effect, Layer } from "effect"
import { HttpMiddleware } from "effect/http"
import { RpcSerialization, RpcServer } from "effect/rpc"
import { CHAT_LIFETIME } from "../chat/ChatRoom.ts"
import { tactChat } from "../chat/TactChat.ts"
import { makeFetch, TactHandlers } from "../routes.ts"
import { AuthenticationLive, Sessions } from "../Sessions.ts"

const testSessions = Layer.succeed(Sessions, {
  verify: (token) => {
    const user = TEST_USERS.find((user) => user.token === token)
    return user === undefined
      ? Effect.fail(new Unauthorized())
      : Effect.succeed({ id: user.id, name: user.name })
  },
})

/** The server for local development: test users, and chats that can end sooner. */
export default Cloudflare.Worker(
  "api",
  {
    main: import.meta.url,
    dev: {
      // Lets a phone on the same Wi-Fi reach it.
      host: "0.0.0.0",
      // The app expects this port, so a taken one is an error. Tests use another.
      port: Number(process.env.TACT_DEV_PORT ?? 1337),
      strictPort: true,
    },
  },
  Effect.gen(function* () {
    const { chats, directory, fetch } = yield* makeFetch

    const testHandlers = TestRpcs.toLayer({
      StartTestChat: ({ with: peerId }) =>
        Effect.gen(function* () {
          const me = yield* CurrentUser
          const peer = TEST_USERS.find((user) => user.id === peerId && user.id !== me.id)
          if (peer === undefined) return yield* Effect.die("Not a test user")
          const id = ChatId.make(crypto.randomUUID())
          const other = { id: peer.id, name: peer.name }
          const { endsAt } = yield* chats.getByName(id).open({ id, people: [me, other] })
          return { id, peer: other, endsAt }
        }),
    })

    const services = Layer.mergeAll(
      testHandlers,
      TactHandlers,
      AuthenticationLive,
      RpcSerialization.layerJson,
    ).pipe(Layer.provide(directory), Layer.provideMerge(testSessions))
    const rpc = Effect.flatten(RpcServer.toHttpEffect(DevRpcs))
    // The app in a browser is on another port, so it needs CORS. Phones don't.
    return { fetch: HttpMiddleware.cors()(fetch(rpc)).pipe(Effect.provide(services)) }
  }).pipe(
    Effect.provide(
      Layer.unwrap(
        Config.Duration("TACT_DEV_CHAT_LIFETIME").pipe(
          Config.withDefault(CHAT_LIFETIME),
          Effect.map(tactChat),
        ),
      ),
    ),
    Effect.provide(Cloudflare.D1.QueryDatabaseBinding),
  ),
)
