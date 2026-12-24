import {
  type ChatPhotoRefusal,
  ChatPhotoRefused,
  MAX_PHOTO_BYTES,
  MessageId,
  type UserId,
} from "@tact/api"
import { Effect, Schema } from "effect"
import { HttpServerRequest, HttpServerResponse } from "effect/http"
import { Accounts, checkedPersonOf } from "../accounts/Accounts.ts"
import { cleanJpeg } from "../profiles/jpeg.ts"
import { PhotoCheck } from "../profiles/PhotoCheck.ts"
import { SHORTEST_SIDE } from "../profiles/Photos.ts"
import { isLongerThan } from "../profiles/photoRoutes.ts"
import { bearerToken } from "../Sessions.ts"
import type { NewChatPhoto } from "./ChatRoom.ts"

const isMessageId = Schema.is(MessageId)

/** Stands for the Durable Object of one chat. */
interface ChatWithPhotos<E, R> {
  readonly addPhoto: (
    userId: UserId,
    photo: NewChatPhoto,
  ) => Effect.Effect<ChatPhotoRefusal | null, E, R>
  readonly openPhoto: (id: MessageId, key: string) => Effect.Effect<Uint8Array | null, E, R>
}

const refuse = (reason: ChatPhotoRefusal) =>
  HttpServerResponse.schemaJson(ChatPhotoRefused)({ reason }, { status: 422 })

const add = Effect.fn("addChatPhoto")(function* <E, R>(chat: ChatWithPhotos<E, R>, id: MessageId) {
  const request = yield* HttpServerRequest.HttpServerRequest
  const accounts = yield* Accounts
  const me = yield* Effect.flatMap(accounts.verify(bearerToken(request.headers)), checkedPersonOf)
  // Before reading it, so nobody can fill the server's memory.
  if (isLongerThan(MAX_PHOTO_BYTES, request.headers)) {
    return HttpServerResponse.empty({ status: 413 })
  }
  const jpeg = cleanJpeg(new Uint8Array(yield* request.arrayBuffer))
  if (jpeg === null) return yield* refuse("unreadable")
  const { bytes, width, height } = jpeg
  if (Math.min(width, height) < SHORTEST_SIDE) return yield* refuse("tooSmall")
  const state = yield* (yield* PhotoCheck).look(bytes)
  if (state === "refused") return yield* refuse("refused")
  const refusal = yield* chat.addPhoto(me.id, { id, jpeg: bytes, width, height, state })
  return refusal === null ? HttpServerResponse.empty({ status: 204 }) : yield* refuse(refusal)
})

const load = Effect.fn("loadChatPhoto")(function* <E, R>(
  chat: ChatWithPhotos<E, R>,
  id: MessageId,
  key: string,
) {
  const jpeg = yield* chat.openPhoto(id, key)
  if (jpeg === null) return HttpServerResponse.empty({ status: 404 })
  return HttpServerResponse.uint8Array(jpeg, {
    contentType: "image/jpeg",
    // The chat disappears, so no copy may stay anywhere.
    headers: { "cache-control": "private, no-store", "x-content-type-options": "nosniff" },
  })
})

/** PUT sends a photo to a chat, GET loads one. Undefined for every other address. */
export const chatPhotoRoute = <E, R>(
  method: string,
  url: URL,
  chatOf: (id: string) => ChatWithPhotos<E, R> | undefined,
) => {
  const [, chatId = "", id] = /^\/chats\/([^/]+)\/photos\/([^/]+)$/.exec(url.pathname) ?? []
  if (!isMessageId(id)) return undefined
  const chat = chatOf(chatId)
  if (chat === undefined) return undefined
  if (method === "GET") return load(chat, id, url.searchParams.get("key") ?? "")
  if (method !== "PUT") return undefined
  return add(chat, id).pipe(
    Effect.catchTag(["HttpServerError", "HttpBodyError"], () =>
      Effect.succeed(HttpServerResponse.empty({ status: 400 })),
    ),
  )
}
