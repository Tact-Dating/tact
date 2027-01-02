import {
  ASKS_PERSON,
  type ChatPhotoRefusal,
  ChatPhotoRefused,
  CLIP_SECONDS,
  ClipKind,
  LoudnessBars,
  MAX_CLIP_BYTES,
  MAX_PHOTO_BYTES,
  MessageId,
  type UserId,
} from "@tact/api"
import { Effect, Schema } from "effect"
import { HttpServerRequest, HttpServerResponse } from "effect/http"
import { Accounts, checkedPersonOf } from "../accounts/Accounts.ts"
import { cleanJpeg } from "../profiles/jpeg.ts"
import { cleanMp4 } from "../profiles/mp4.ts"
import { orUnsure, PhotoCheck } from "../profiles/PhotoCheck.ts"
import { readParts, SHORTEST_SIDE } from "../profiles/Photos.ts"
import { blurIn, isLongerThan, sendParts } from "../profiles/photoRoutes.ts"
import { TakenDown } from "../profiles/TakenDown.ts"
import { bearerToken } from "../Sessions.ts"
import { CLIP_PART, type NewChatClip, type NewChatPhoto } from "./ChatRoom.ts"

const isMessageId = Schema.is(MessageId)
const isClipKind = Schema.is(ClipKind)
const isLoudness = Schema.is(LoudnessBars)

/** Stands for the Durable Object of one chat. */
interface ChatWithFiles<E, R> {
  readonly addPhoto: (
    userId: UserId,
    photo: NewChatPhoto,
  ) => Effect.Effect<ChatPhotoRefusal | null, E, R>
  readonly openPhoto: (id: MessageId, key: string) => Effect.Effect<Uint8Array | null, E, R>
  readonly addClip: (
    userId: UserId,
    clip: NewChatClip,
  ) => Effect.Effect<ChatPhotoRefusal | null, E, R>
  readonly findClip: (
    id: MessageId,
    key: string,
  ) => Effect.Effect<{ readonly length: number; readonly kind: ClipKind } | null, E, R>
  readonly clipPart: (
    id: MessageId,
    key: string,
    part: number,
  ) => Effect.Effect<Uint8Array | null, E, R>
}

// The chat disappears, so no copy may stay anywhere.
export const NO_COPIES = {
  "cache-control": "private, no-store",
  "x-content-type-options": "nosniff",
}

/** Reads what someone sends, and answers with why `add` did not take it. */
const upload = Effect.fn("addChatFile")(function* <E, R>(
  most: number,
  add: (me: UserId, file: Uint8Array) => Effect.Effect<ChatPhotoRefusal | "takenDown" | null, E, R>,
) {
  const request = yield* HttpServerRequest.HttpServerRequest
  const accounts = yield* Accounts
  const me = yield* Effect.flatMap(accounts.verify(bearerToken(request.headers)), checkedPersonOf)
  // Before reading it, so nobody can fill the server's memory.
  if (isLongerThan(most, request.headers)) return HttpServerResponse.empty({ status: 413 })
  const refusal = yield* add(me.id, new Uint8Array(yield* request.arrayBuffer))
  if (refusal === null) return HttpServerResponse.empty({ status: 204 })
  return yield* HttpServerResponse.schemaJson(ChatPhotoRefused)(
    refusal === "takenDown" ? { reason: "refused", final: true } : { reason: refusal },
    { status: 422 },
  )
})

const addPhoto = Effect.fnUntraced(function* <E, R>(
  chat: ChatWithFiles<E, R>,
  id: MessageId,
  blur: string | null,
  asksPerson: boolean,
  me: UserId,
  original: Uint8Array,
) {
  const jpeg = cleanJpeg(original)
  if (jpeg === null) return "unreadable"
  const { bytes, width, height } = jpeg
  if (Math.min(width, height) < SHORTEST_SIDE) return "tooSmall"
  const known = yield* (yield* TakenDown).find(me, bytes)
  if (known !== null && known.own !== null) return "takenDown"
  if (known !== null && !asksPerson) return "refused"
  const state = asksPerson ? "checking" : yield* orUnsure((yield* PhotoCheck).look(id, bytes))
  if (state === "refused") return "refused"
  return yield* chat.addPhoto(me, { id, jpeg: bytes, width, height, state, blur })
})

const addClip = Effect.fnUntraced(function* <E, R>(
  chat: ChatWithFiles<E, R>,
  id: MessageId,
  kind: ClipKind,
  bars: string,
  blur: string | null,
  asksPerson: boolean,
  me: UserId,
  original: Uint8Array,
) {
  const clean = cleanMp4(original, { ...CLIP_SECONDS[kind], onlySound: kind === "voice" })
  if (clean === null) return "unreadable"
  const { bytes, seconds } = clean
  // Nothing listens to voice messages. The rules are about what can be seen.
  const look = Effect.flatMap(PhotoCheck, (check) => orUnsure(check.watch(id, bytes, seconds)))
  const state = kind === "voice" ? "shown" : asksPerson ? "checking" : yield* look
  if (state === "refused") return "refused"
  return yield* chat.addClip(me, { id, kind, state, seconds, bars, bytes, blur })
})

const load = Effect.fn("loadChatPhoto")(function* <E, R>(
  chat: ChatWithFiles<E, R>,
  id: MessageId,
  key: string,
) {
  const jpeg = yield* chat.openPhoto(id, key)
  if (jpeg === null) return HttpServerResponse.empty({ status: 404 })
  return HttpServerResponse.uint8Array(jpeg, {
    contentType: "image/jpeg",
    headers: NO_COPIES,
  })
})

const loadClip = Effect.fn("loadChatClip")(function* <E, R>(
  chat: ChatWithFiles<E, R>,
  id: MessageId,
  key: string,
) {
  const context = yield* Effect.context<R>()
  const clip = yield* chat.findClip(id, key)
  if (clip === null) return HttpServerResponse.empty({ status: 404 })
  const read = (first: number, last: number) =>
    readParts(CLIP_PART, first, last, (part) =>
      chat.clipPart(id, key, part).pipe(Effect.orDie, Effect.provideContext(context)),
    )
  return yield* sendParts(
    { length: clip.length, read },
    { contentType: clip.kind === "voice" ? "audio/mp4" : "video/mp4", headers: NO_COPIES },
  )
})

/** PUT sends a photo or a clip to a chat, GET loads one. Undefined for every other address. */
export const chatFileRoute = <E, R>(
  method: string,
  url: URL,
  chatOf: (id: string) => ChatWithFiles<E, R> | undefined,
) => {
  const [, chatId = "", files, id] =
    /^\/chats\/([^/]+)\/(photos|clips)\/([^/]+)$/.exec(url.pathname) ?? []
  if (!isMessageId(id)) return undefined
  const chat = chatOf(chatId)
  if (chat === undefined) return undefined
  const key = url.searchParams.get("key") ?? ""
  if (method === "GET") return (files === "clips" ? loadClip : load)(chat, id, key)
  if (method !== "PUT") return undefined
  const kind = url.searchParams.get("kind")
  const bars = url.searchParams.get("bars") ?? ""
  if (files === "clips" && !(isClipKind(kind) && isLoudness(bars))) return undefined
  const blur = blurIn(url)
  // The check refused it, and whoever sends it wants a moderator to look.
  const asksPerson = url.searchParams.has(ASKS_PERSON)
  const adding = isClipKind(kind)
    ? upload(MAX_CLIP_BYTES[kind], (me, mp4) =>
        addClip(chat, id, kind, bars, blur, asksPerson, me, mp4),
      )
    : upload(MAX_PHOTO_BYTES, (me, jpeg) => addPhoto(chat, id, blur, asksPerson, me, jpeg))
  return adding.pipe(
    Effect.catchTag(["HttpServerError", "HttpBodyError"], () =>
      Effect.succeed(HttpServerResponse.empty({ status: 400 })),
    ),
  )
}
