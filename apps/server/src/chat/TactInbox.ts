import * as Cloudflare from "@alchemy.run/cloudflare"
import { SqliteClient } from "@effect/sql-sqlite-do"
import {
  CHAT_SUBPROTOCOL,
  ChatClose,
  type ChatId,
  ChatNews,
  INBOX_PING,
  INBOX_PONG,
  type InboxEvent,
  InboxEventJson,
} from "@tact/api"
import type { RuntimeContext } from "alchemy/RuntimeContext"
import { Clock, Context, Effect, Layer, Schema } from "effect"
import { HttpServerResponse } from "effect/http"
import { SqlClient } from "effect/sql"

/**
 * The Durable Object with the inbox of one person: what is new in each of their
 * chats, but nothing of what was said. The app stays connected to it while it is open.
 */
export class TactInbox extends Cloudflare.DurableObject<
  TactInbox,
  {
    /**
     * Only the chat itself calls this. An older number than the last one is ignored. Says if
     * there is something new after they had seen everything: that is when a phone is told.
     */
    readonly tell: (news: ChatNews, number: number) => Effect.Effect<boolean>
    readonly remove: (id: ChatId) => Effect.Effect<void>
    /** Only says so. Whoever isn't connected sees it when their app opens. */
    readonly profileChanged: () => Effect.Effect<void>
    /** Null when the chat is over. */
    readonly newsOf: (id: ChatId) => Effect.Effect<ChatNews | null>
    /** Closes all connections. A phone that is still signed in connects again. */
    readonly disconnect: () => Effect.Effect<void>
    /** Deletes everything stored here, for when the account is deleted. */
    readonly forget: () => Effect.Effect<void>
  }
>()("TactEuInbox") {}

/** Exists only inside Cloudflare, so it has no import. */
declare const WebSocketRequestResponsePair: typeof import("@cloudflare/workers-types").WebSocketRequestResponsePair

const encodeEvent = Schema.encodeSync(InboxEventJson)
const NewsJson = Schema.fromJsonString(ChatNews)
const encodeNews = Schema.encodeSync(NewsJson)
const decodeRows = Schema.decodeUnknownEffect(Schema.Array(Schema.Struct({ news: NewsJson })))
const decodeKnown = Schema.decodeUnknownEffect(
  Schema.Array(Schema.Struct({ number: Schema.Int, news: NewsJson })),
)

/** Two phones and a tablet are plenty. More than this is not a person. */
const MOST_CONNECTIONS = 10

export const tactInbox = TactInbox.make(
  Effect.gen(function* () {
    const state = yield* Cloudflare.DurableObjectState

    return Effect.gen(function* () {
      const runtime = yield* Effect.context<RuntimeContext>()
      const services = yield* Layer.build(SqliteClient.layer({ storage: state.raw.storage }))
      const sql = Context.get(services, SqlClient.SqlClient)
      // Cloudflare answers these itself, without waking this object up.
      state.raw.setWebSocketAutoResponse(new WebSocketRequestResponsePair(INBOX_PING, INBOX_PONG))

      const hasTable = sql`
        SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'chats'`.pipe(
        Effect.map((tables) => tables.length > 0),
      )
      const broadcast = (event: InboxEvent) =>
        Effect.gen(function* () {
          for (const socket of yield* state.getWebSockets()) {
            yield* socket.send(encodeEvent(event)).pipe(Effect.ignoreCause)
          }
        }).pipe(Effect.provideContext(runtime))

      const everything = Effect.gen(function* () {
        if (!(yield* hasTable)) return []
        // A chat takes itself out when it ends. This is for one that could not.
        const now = yield* Clock.currentTimeMillis
        yield* sql`DELETE FROM chats WHERE ends_at <= ${now}`
        const rows = yield* sql`SELECT news FROM chats`.pipe(Effect.flatMap(decodeRows))
        return rows.map(({ news }) => news)
      }).pipe(Effect.orDie)

      return {
        tell: (news: ChatNews, number: number) =>
          Effect.gen(function* () {
            yield* sql`CREATE TABLE IF NOT EXISTS chats (
              id TEXT PRIMARY KEY, news TEXT NOT NULL, number INTEGER NOT NULL, ends_at INTEGER)`
            const [known] = yield* sql`SELECT number, news FROM chats WHERE id = ${news.id}`.pipe(
              Effect.flatMap(decodeKnown),
            )
            if (known !== undefined && known.number >= number) return false
            yield* sql`INSERT OR REPLACE INTO chats (id, news, number, ends_at)
              VALUES (${news.id}, ${encodeNews(news)}, ${number}, ${news.endsAt})`
            yield* broadcast({ _tag: "ChatChanged", chat: news })
            return news.unread > 0 && (known?.news.unread ?? 0) === 0
          }).pipe(Effect.orDie),

        remove: (id: ChatId) =>
          Effect.gen(function* () {
            if (!(yield* hasTable)) return
            yield* sql`DELETE FROM chats WHERE id = ${id}`
            yield* broadcast({ _tag: "ChatGone", id })
          }).pipe(Effect.orDie),

        profileChanged: () => broadcast({ _tag: "ProfileChanged" }),

        newsOf: (id: ChatId) =>
          Effect.map(everything, (chats) => chats.find((news) => news.id === id) ?? null),

        disconnect: () =>
          Effect.gen(function* () {
            for (const socket of yield* state.getWebSockets()) {
              yield* socket
                .close(ChatClose.signedOutElsewhere, "Sign in again")
                .pipe(Effect.ignoreCause)
            }
          }).pipe(Effect.provideContext(runtime)),

        forget: () =>
          Effect.gen(function* () {
            for (const socket of yield* state.getWebSockets()) {
              yield* socket.close(1000, "Account deleted").pipe(Effect.ignoreCause)
            }
            yield* state.storage.deleteAll()
          }).pipe(Effect.provideContext(runtime)),

        fetch: Effect.gen(function* () {
          if ((yield* state.getWebSockets()).length >= MOST_CONNECTIONS) {
            return HttpServerResponse.empty({ status: 429 })
          }
          const [response, socket] = yield* Cloudflare.upgrade()
          const chats = yield* everything
          yield* socket.send(encodeEvent({ _tag: "Inbox", chats })).pipe(Effect.ignoreCause)
          // A browser drops the connection unless its subprotocol is confirmed.
          return HttpServerResponse.setHeader(response, "sec-websocket-protocol", CHAT_SUBPROTOCOL)
        }),

        /** The app only ever sends pings, and those don't get here. */
        webSocketMessage: Effect.fnUntraced(function* (socket: Cloudflare.WebSocket) {
          yield* socket.close(1008, "Nothing to say here")
        }),
      }
    })
  }),
)
