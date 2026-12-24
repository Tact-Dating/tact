import * as Cloudflare from "@alchemy.run/cloudflare"
import * as D1 from "@alchemy.run/cloudflare/D1/SQL"
import {
  CHAT_SUBPROTOCOL,
  ChatId,
  CurrentAccount,
  CurrentUser,
  PROVIDER_RETURN_PATH,
  TactRpcs,
} from "@tact/api"
import { Effect, Layer, Schema } from "effect"
import { type Headers, HttpServerRequest, HttpServerResponse } from "effect/http"
import { Accounts, checkedPersonOf } from "./accounts/Accounts.ts"
import { AuthDatabase } from "./accounts/Auth.ts"
import { Logins } from "./accounts/Logins.ts"
import { PhoneCodes } from "./accounts/PhoneCodes.ts"
import { providerReturn } from "./accounts/providerReturn.ts"
import { ChatDirectory } from "./chat/ChatDirectory.ts"
import { TactChat, USER_ID_HEADER } from "./chat/TactChat.ts"
import { Database } from "./Database.ts"
import { REGION } from "./region.ts"
import { bearerToken } from "./Sessions.ts"

const isChatId = Schema.is(ChatId)

/** Cloudflare sets this one itself, so nobody can make it up. */
const addressOf = (headers: Headers.Headers) => headers["cf-connecting-ip"]

/** The account that is calling, as `Logins` wants it. */
const caller = Effect.map(CurrentAccount, ({ me, sessionId }) => ({ userId: me.id, sessionId }))

export const TactHandlers = TactRpcs.toLayer(
  Effect.gen(function* () {
    const accounts = yield* Accounts
    const logins = yield* Logins
    const codes = yield* PhoneCodes
    const directory = yield* ChatDirectory
    return {
      SendCode: ({ phone, language }, { headers }) =>
        codes.send(phone, language, addressOf(headers)),
      SignIn: ({ proof }) => accounts.signIn(proof),

      GetMe: () => Effect.map(CurrentAccount, ({ me }) => me),
      SetBirthDate: ({ birthDate }) =>
        Effect.flatMap(CurrentAccount, ({ me }) => accounts.setBirthDate(me, birthDate)),
      SetName: ({ name }) => Effect.flatMap(CurrentAccount, ({ me }) => accounts.setName(me, name)),
      SetMatching: ({ matching }) =>
        Effect.flatMap(CurrentAccount, ({ me }) => accounts.setMatching(me, matching)),
      PassFaceCheck: ({ result }) =>
        Effect.flatMap(CurrentAccount, ({ me }) => accounts.passFaceCheck(me, result)),
      SignOut: (_, { headers }) => accounts.signOut(bearerToken(headers)),

      ListLogins: () => Effect.flatMap(caller, ({ userId }) => logins.list(userId)),
      SendOwnCode: ({ language }, { headers }) =>
        Effect.flatMap(caller, ({ userId }) =>
          logins.sendOwnCode(userId, language, addressOf(headers)),
        ),
      ConfirmItsMe: ({ proof }) => Effect.flatMap(caller, (me) => logins.confirm(me, proof)),
      ConnectLogin: ({ proof }) => Effect.flatMap(caller, (me) => logins.connect(me, proof)),
      DisconnectLogin: ({ kind }) => Effect.flatMap(caller, (me) => logins.disconnect(me, kind)),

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
  const accounts = yield* Accounts
  if (request.headers.upgrade?.toLowerCase() !== "websocket") {
    return HttpServerResponse.empty({ status: 426 })
  }
  const [protocol, token = ""] = (request.headers["sec-websocket-protocol"] ?? "")
    .split(",")
    .map((part) => part.trim())
  if (protocol !== CHAT_SUBPROTOCOL) return HttpServerResponse.empty({ status: 400 })
  const me = yield* Effect.flatMap(accounts.verify(token), checkedPersonOf)
  // Replaces whatever the phone put in this header, and drops its token.
  const headers = { ...request.headers, [USER_ID_HEADER]: me.id }
  return yield* chats
    .jurisdiction(REGION)
    .getByName(chatId)
    .fetch(request.modify({ headers: headers as never }))
})

/** Everything both servers share. They differ in settings, calls and chat length. */
export const makeFetch = (options: {
  /** Where a login from Google or Apple may be sent. */
  readonly isReturnUrl: (url: string) => boolean
}) =>
  Effect.gen(function* () {
    const chats = yield* TactChat
    const d1 = yield* Cloudflare.D1.QueryDatabase(Database)
    const database = Layer.merge(D1.D1Layer(d1), Layer.effect(AuthDatabase, d1.raw))

    const fetch = <E, R>(rpc: Effect.Effect<HttpServerResponse.HttpServerResponse, E, R>) =>
      Effect.gen(function* () {
        const request = yield* HttpServerRequest.HttpServerRequest
        // Effect's RPC client calls "/rpc/".
        const pathname = new URL(request.url, "http://tact").pathname.replace(/\/$/, "")
        if (pathname === "/health") return HttpServerResponse.text("ok")
        if (pathname === "/rpc" && request.method === "POST") return yield* rpc
        if (pathname === PROVIDER_RETURN_PATH && request.method === "POST") {
          return yield* providerReturn(options.isReturnUrl)
        }
        const chatId = /^\/chats\/([^/]+)\/live$/.exec(pathname)?.[1]
        if (isChatId(chatId)) return yield* liveChat(chats, chatId)
        return HttpServerResponse.empty({ status: 404 })
      }).pipe(
        Effect.catchTag(["Unauthorized", "SignUpUnfinished"], () =>
          Effect.succeed(HttpServerResponse.empty({ status: 401 })),
        ),
        Effect.catchTag("FaceCheckNeeded", () =>
          Effect.succeed(HttpServerResponse.empty({ status: 403 })),
        ),
      )

    return { chats: chats.jurisdiction(REGION), database, fetch }
  })
