import * as Cloudflare from "@alchemy.run/cloudflare"
import * as D1 from "@alchemy.run/cloudflare/D1/SQL"
import { SqliteClient } from "@effect/sql-sqlite-do"
import {
  CHAT_SUBPROTOCOL,
  ChatClose,
  ChatCommandJson,
  type ChatEvent,
  ChatEventJson,
  UserId,
} from "@tact/api"
import type { RuntimeContext } from "alchemy/RuntimeContext"
import { Context, type Duration, Effect, Layer, Schema } from "effect"
import { HttpServerRequest, HttpServerResponse } from "effect/http"
import { Database } from "../Database.ts"
import { ChatDirectory, type NewChat } from "./ChatDirectory.ts"
import { ChatHost, ChatRoom } from "./ChatRoom.ts"

/** Set by the Worker after it checked who is connecting. */
export const USER_ID_HEADER = "x-tact-user-id"

const encodeEvent = Schema.encodeSync(ChatEventJson)
const decodeCommand = Schema.decodeUnknownEffect(ChatCommandJson)

/** The Durable Object that holds one chat. */
export class TactChat extends Cloudflare.DurableObject<
  TactChat,
  { readonly open: (chat: NewChat) => Effect.Effect<{ readonly endsAt: number | null }> }
>()("TactChat") {}

export const tactChat = (lifetime: Duration.Duration) =>
  TactChat.make(
    Effect.gen(function* () {
      const state = yield* Cloudflare.DurableObjectState
      const d1 = yield* Cloudflare.D1.QueryDatabase(Database)
      const directory = ChatDirectory.layer.pipe(Layer.provide(D1.D1Layer(d1)))

      return Effect.gen(function* () {
        const runtime = yield* Effect.context<RuntimeContext>()

        const host = ChatHost.of({
          setAlarm: (at) => state.storage.setAlarm(at).pipe(Effect.provideContext(runtime)),
          clearAlarm: state.storage.deleteAlarm().pipe(Effect.provideContext(runtime)),
          broadcast: (event) =>
            Effect.gen(function* () {
              for (const socket of yield* state.getWebSockets()) {
                yield* sendTo(socket, event)
              }
            }).pipe(Effect.provideContext(runtime)),
          disconnect: Effect.gen(function* () {
            for (const socket of yield* state.getWebSockets()) yield* endFor(socket)
          }).pipe(Effect.provideContext(runtime)),
          wipe: state.storage.deleteAll().pipe(Effect.provideContext(runtime)),
        })

        const services = yield* Layer.build(
          ChatRoom.layer({ lifetime }).pipe(
            Layer.provide([
              Layer.succeed(ChatHost, host),
              directory,
              SqliteClient.layer({ storage: state.raw.storage }),
            ]),
          ),
        )
        const room = Context.get(services, ChatRoom)

        return {
          open: room.open,
          alarm: () => room.onAlarm,

          fetch: Effect.gen(function* () {
            const request = yield* HttpServerRequest.HttpServerRequest
            const userId = UserId.make(request.headers[USER_ID_HEADER] ?? "")
            const [response, socket] = yield* Cloudflare.upgrade()
            yield* socket.setAttachment(UserId, userId).pipe(Effect.orDie)
            yield* room.enter(userId).pipe(
              Effect.flatMap((opened) => sendTo(socket, opened)),
              Effect.catchTag("ChatNotFound", () => endFor(socket)),
            )
            // A browser drops the connection unless its subprotocol is confirmed.
            return HttpServerResponse.setHeader(
              response,
              "sec-websocket-protocol",
              CHAT_SUBPROTOCOL,
            )
          }),

          webSocketMessage: Effect.fnUntraced(function* (socket, data) {
            const userId = yield* socket.getAttachment(UserId).pipe(Effect.orDie)
            const command = yield* Effect.option(decodeCommand(data))
            if (command._tag === "None") {
              return yield* socket.close(ChatClose.badCommand, "Unreadable command")
            }
            yield* room.handle(userId, command.value).pipe(
              Effect.catchTags({
                ChatNotFound: () => endFor(socket),
                TooManyMessages: ({ id, retryAfter }) =>
                  sendTo(socket, { _tag: "SendRefused", id, retryAfter }),
              }),
            )
          }),
        }
      })
    }).pipe(Effect.provide(Cloudflare.D1.QueryDatabaseBinding)),
  )

/** A phone can be gone before its close arrives. That must not stop the others. */
const sendTo = (socket: Cloudflare.WebSocket, event: ChatEvent) =>
  socket.send(encodeEvent(event)).pipe(Effect.ignoreCause)

const endFor = (socket: Cloudflare.WebSocket) =>
  sendTo(socket, { _tag: "Ended" }).pipe(
    Effect.andThen(socket.close(ChatClose.ended, "Chat ended")),
    Effect.ignoreCause,
  )
