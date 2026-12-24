import { MAX_PHOTO_BYTES, Photo, PhotoId, PhotoRefused } from "@tact/api"
import { Effect, Schema } from "effect"
import { HttpServerRequest, HttpServerResponse } from "effect/http"
import { Accounts, personOf } from "../accounts/Accounts.ts"
import { bearerToken } from "../Sessions.ts"
import { Photos } from "./Photos.ts"

const isPhotoId = Schema.is(PhotoId)

const upload = Effect.fnUntraced(function* (id: PhotoId) {
  const request = yield* HttpServerRequest.HttpServerRequest
  const accounts = yield* Accounts
  const photos = yield* Photos
  const me = yield* Effect.flatMap(accounts.verify(bearerToken(request.headers)), personOf)
  // Before reading it, so nobody can fill the server's memory.
  const length = Number(request.headers["content-length"] ?? Number.NaN)
  if (!(length <= MAX_PHOTO_BYTES)) return HttpServerResponse.empty({ status: 413 })
  const jpeg = new Uint8Array(yield* request.arrayBuffer)
  return yield* photos.add(me.id, id, jpeg).pipe(
    Effect.flatMap((photo) => HttpServerResponse.schemaJson(Photo)(photo)),
    Effect.catchTag("PhotoNotAdded", ({ reason }) =>
      HttpServerResponse.schemaJson(PhotoRefused)({ reason }, { status: 422 }),
    ),
  )
})

const download = Effect.fnUntraced(function* (id: PhotoId, query: URLSearchParams) {
  const jpeg = yield* (yield* Photos).open(id, query)
  if (jpeg === null) return HttpServerResponse.empty({ status: 404 })
  return HttpServerResponse.uint8Array(jpeg, {
    contentType: "image/jpeg",
    headers: {
      // Only for the phone itself. The path changes when this is over.
      "cache-control": "private, max-age=86400, immutable",
      "x-content-type-options": "nosniff",
    },
  })
})

/** PUT adds a photo, GET loads one. Undefined for every other address. */
export const photoRoute = (method: string, url: URL) => {
  const id = /^\/photos\/([^/]+)$/.exec(url.pathname)?.[1]
  if (!isPhotoId(id)) return undefined
  if (method === "GET") return download(id, url.searchParams)
  if (method !== "PUT") return undefined
  return upload(id).pipe(
    Effect.catchTag(["HttpServerError", "HttpBodyError"], () =>
      Effect.succeed(HttpServerResponse.empty({ status: 400 })),
    ),
  )
}
