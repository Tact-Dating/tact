import {
  Blur,
  MAX_PHOTO_BYTES,
  MAX_VIDEO_BYTES,
  Photo,
  PhotoId,
  PhotoRefused,
  type UserId,
  Video,
  VideoTopic,
} from "@tact/api"
import { Effect, Schema } from "effect"
import { type Headers, HttpServerRequest, HttpServerResponse } from "effect/http"
import { Accounts, personOf } from "../accounts/Accounts.ts"
import { bearerToken } from "../Sessions.ts"
import { leavesNoCopy, type OpenVideo, type PhotoNotAdded, Photos } from "./Photos.ts"

const isPhotoId = Schema.is(PhotoId)

const isVideoTopic = Schema.is(VideoTopic)

const isBlur = Schema.is(Blur)

/** Null when there is none, or when it could not be drawn. The picture is fine without. */
export const blurIn = (url: URL) => {
  const blur = url.searchParams.get("blur")
  return isBlur(blur) ? blur : null
}

/** Also when it doesn't say how long it is. */
export const isLongerThan = (most: number, headers: Headers.Headers) =>
  !(Number(headers["content-length"] ?? Number.NaN) <= most)

/** Reads what a signed-in person sends, and answers with what `add` makes of it. */
const upload = Effect.fnUntraced(function* <A>(
  most: number,
  schema: Schema.Codec<A, unknown>,
  add: (owner: UserId, bytes: Uint8Array) => Effect.Effect<A, PhotoNotAdded>,
) {
  const request = yield* HttpServerRequest.HttpServerRequest
  const accounts = yield* Accounts
  const me = yield* Effect.flatMap(accounts.verify(bearerToken(request.headers)), personOf)
  // Before reading it, so nobody can fill the server's memory.
  if (isLongerThan(most, request.headers)) return HttpServerResponse.empty({ status: 413 })
  return yield* add(me.id, new Uint8Array(yield* request.arrayBuffer)).pipe(
    Effect.flatMap((added) => HttpServerResponse.schemaJson(schema)(added)),
    Effect.catchTag("PhotoNotAdded", ({ reason }) =>
      HttpServerResponse.schemaJson(PhotoRefused)({ reason }, { status: 422 }),
    ),
  )
})

const headersFor = (query: URLSearchParams) => ({
  // Only for the phone itself. The path changes when this is over.
  "cache-control": leavesNoCopy(query) ? "private, no-store" : "private, max-age=86400, immutable",
  "x-content-type-options": "nosniff",
})

const download = Effect.fnUntraced(function* (id: PhotoId, query: URLSearchParams) {
  const jpeg = yield* (yield* Photos).open(id, query)
  if (jpeg === null) return HttpServerResponse.empty({ status: 404 })
  return HttpServerResponse.uint8Array(jpeg, {
    contentType: "image/jpeg",
    headers: headersFor(query),
  })
})

/** The first and last byte that a phone asks for, or null when there is no such part. */
export const rangeOf = (header: string | undefined, length: number) => {
  const [, from = "", to = ""] = /^bytes=(\d*)-(\d*)$/.exec(header ?? "") ?? []
  if (from === "" && to === "") return { first: 0, last: length - 1, whole: true }
  const first = from === "" ? Math.max(0, length - Number(to)) : Number(from)
  const last = from === "" || to === "" ? length - 1 : Math.min(Number(to), length - 1)
  return first <= last ? { first, last, whole: false } : null
}

/** iPhones play a video or a sound only from a server that can send parts of it. */
export const sendParts = Effect.fnUntraced(function* (
  { length, read }: OpenVideo,
  type: { readonly contentType: string; readonly headers: Record<string, string> },
) {
  const { headers } = yield* HttpServerRequest.HttpServerRequest
  const range = rangeOf(headers.range, length)
  if (range === null) {
    return HttpServerResponse.empty({
      status: 416,
      headers: { "content-range": `bytes */${length}` },
    })
  }
  const { first, last, whole } = range
  return HttpServerResponse.stream(read(first, last), {
    status: whole ? 200 : 206,
    contentType: type.contentType,
    contentLength: last - first + 1,
    headers: {
      ...type.headers,
      "accept-ranges": "bytes",
      ...(!whole && { "content-range": `bytes ${first}-${last}/${length}` }),
    },
  })
})

const downloadVideo = Effect.fnUntraced(function* (id: PhotoId, query: URLSearchParams) {
  const video = yield* (yield* Photos).openVideo(id, query)
  if (video === null) return HttpServerResponse.empty({ status: 404 })
  return yield* sendParts(video, { contentType: "video/mp4", headers: headersFor(query) })
})

/** PUT adds a photo or video, GET loads one. Undefined for every other address. */
export const photoRoute = (method: string, url: URL) => {
  const [, kind, id] = /^\/(photos|videos)\/([^/]+)$/.exec(url.pathname) ?? []
  if (!isPhotoId(id)) return undefined
  const isVideo = kind === "videos"
  if (method === "GET") return (isVideo ? downloadVideo : download)(id, url.searchParams)
  if (method !== "PUT") return undefined
  const topic = url.searchParams.get("topic")
  const blur = blurIn(url)
  if (isVideo && !isVideoTopic(topic)) return undefined
  return Effect.flatMap(Photos, (photos) =>
    isVideo && isVideoTopic(topic)
      ? upload(MAX_VIDEO_BYTES, Video, (me, mp4) => photos.addVideo(me, id, topic, mp4, blur))
      : upload(MAX_PHOTO_BYTES, Photo, (me, jpeg) => photos.add(me, id, jpeg, blur)),
  ).pipe(
    Effect.catchTag(["HttpServerError", "HttpBodyError"], () =>
      Effect.succeed(HttpServerResponse.empty({ status: 400 })),
    ),
  )
}
