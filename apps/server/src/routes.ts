import * as Cloudflare from "@alchemy.run/cloudflare"
import * as D1 from "@alchemy.run/cloudflare/D1/SQL"
import { CHAT_SUBPROTOCOL, ChatId, CurrentUser, TactRpcs } from "@tact/api"
import { Effect, Layer, Schema } from "effect"
import { HttpServerRequest, HttpServerResponse } from "effect/http"
import { ChatDirectory } from "./chat/ChatDirectory.ts"
import { TactChat, USER_ID_HEADER } from "./chat/TactChat.ts"
import { Database } from "./Database.ts"
import { REGION } from "./region.ts"
import { Sessions } from "./Sessions.ts"

const isChatId = Schema.is(ChatId)

export const TactHandlers = TactRpcs.toLayer(
  Effect.gen(function* () {
    const directory = yield* ChatDirectory
    return {
      ListChats: () => Effect.flatMap(CurrentUser, (me) => directory.listFor(me.id)),
    }
  }),
)

/** Connects a signed-in person to one chat's Durable Object. */
const liveChat = Effect.fn("liveChat")(function* (
  chats: Effect.Success<typeof TactChat>,
  chatId: ChatId,
) {
  const request = yield* HttpServerRequest.HttpServerRequest
  const sessions = yield* Sessions
  if (request.headers.upgrade?.toLowerCase() !== "websocket") {
    return HttpServerResponse.empty({ status: 426 })
  }
  const [protocol, token = ""] = (request.headers["sec-websocket-protocol"] ?? "")
    .split(",")
    .map((part) => part.trim())
  if (protocol !== CHAT_SUBPROTOCOL) return HttpServerResponse.empty({ status: 400 })
  const me = yield* sessions.verify(token)
  // Replaces whatever the phone put in this header, and drops its token.
  const headers = { ...request.headers, [USER_ID_HEADER]: me.id }
  return yield* chats
    .jurisdiction(REGION)
    .getByName(chatId)
    .fetch(request.modify({ headers: headers as never }))
})

/** Everything both servers share. They differ in sessions, calls and chat length. */
export const makeFetch = Effect.gen(function* () {
  const chats = yield* TactChat
  const d1 = yield* Cloudflare.D1.QueryDatabase(Database)
  const directory = ChatDirectory.layer.pipe(Layer.provide(D1.D1Layer(d1)))

  const fetch = <E, R>(rpc: Effect.Effect<HttpServerResponse.HttpServerResponse, E, R>) =>
    Effect.gen(function* () {
      const request = yield* HttpServerRequest.HttpServerRequest
      // Effect's RPC client calls "/rpc/".
      const pathname = new URL(request.url, "http://tact").pathname.replace(/\/$/, "")
      if (pathname === "/health") return HttpServerResponse.text("ok")
      if (pathname === "/rpc" && request.method === "POST") return yield* rpc
      const chatId = /^\/chats\/([^/]+)\/live$/.exec(pathname)?.[1]
      if (isChatId(chatId)) return yield* liveChat(chats, chatId)
      return HttpServerResponse.empty({ status: 404 })
    }).pipe(
      Effect.catchTag("Unauthorized", () =>
        Effect.succeed(HttpServerResponse.empty({ status: 401 })),
      ),
    )

  return { chats: chats.jurisdiction(REGION), directory, fetch }
})
