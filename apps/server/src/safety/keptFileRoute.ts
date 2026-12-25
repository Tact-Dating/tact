import { ChatId, MessageId } from "@tact/api"
import { Effect, Schema, Stream } from "effect"
import { HttpServerResponse } from "effect/http"
import { NO_COPIES } from "../chat/chatFileRoutes.ts"
import { sendParts } from "../profiles/photoRoutes.ts"
import { KeptChats } from "./KeptChats.ts"

const TYPES = { photo: "image/jpeg", voice: "audio/mp4", circle: "video/mp4" } as const

const isChatId = Schema.is(ChatId)
const isMessageId = Schema.is(MessageId)
const isKind = Schema.is(Schema.Literals(["photo", "voice", "circle"]))

/** GET loads a file of an ended chat that a moderator has opened. Undefined for other addresses. */
export const keptFileRoute = (method: string, url: URL) => {
  const [, chat, message] = /^\/kept-chats\/([^/]+)\/([^/]+)$/.exec(url.pathname) ?? []
  const kind = url.searchParams.get("kind")
  if (method !== "GET" || !isChatId(chat) || !isMessageId(message) || !isKind(kind))
    return undefined
  return Effect.gen(function* () {
    const kept = yield* KeptChats
    const bytes = yield* kept.load(chat, message, kind, url.searchParams)
    if (bytes === null) return HttpServerResponse.empty({ status: 404 })
    const read = (first: number, last: number) => Stream.succeed(bytes.subarray(first, last + 1))
    return yield* sendParts(
      { length: bytes.length, read },
      { contentType: TYPES[kind], headers: NO_COPIES },
    )
  })
}
