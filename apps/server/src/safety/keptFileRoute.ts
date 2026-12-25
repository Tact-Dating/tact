import { ChatId, MessageId, PhotoId, UserId } from "@tact/api"
import { Effect, Schema, Stream } from "effect"
import { HttpServerResponse } from "effect/http"
import { NO_COPIES } from "../chat/chatFileRoutes.ts"
import { sendParts } from "../profiles/photoRoutes.ts"
import { KeptCopies } from "./KeptCopies.ts"

const TYPES = {
  photo: "image/jpeg",
  voice: "audio/mp4",
  circle: "video/mp4",
  video: "video/mp4",
} as const

const isFile = Schema.is(
  Schema.Union([
    Schema.Struct({
      in: ChatId,
      id: MessageId,
      kind: Schema.Literals(["photo", "voice", "circle"]),
    }),
    Schema.Struct({ in: UserId, id: PhotoId, kind: Schema.Literals(["photo", "video"]) }),
  ]),
)

/**
 * GET loads a file of an ended chat or a deleted profile that a moderator has opened. Undefined for
 * every other address.
 */
export const keptFileRoute = (method: string, url: URL) => {
  const [, copy, id] = /^\/kept\/([^/]+)\/([^/]+)$/.exec(url.pathname) ?? []
  const file = { in: copy, id, kind: url.searchParams.get("kind") }
  if (method !== "GET" || !isFile(file)) return undefined
  return Effect.gen(function* () {
    const kept = yield* KeptCopies
    const bytes = yield* kept.load(file, url.searchParams)
    if (bytes === null) return HttpServerResponse.empty({ status: 404 })
    const read = (first: number, last: number) => Stream.succeed(bytes.subarray(first, last + 1))
    return yield* sendParts(
      { length: bytes.length, read },
      { contentType: TYPES[file.kind], headers: NO_COPIES },
    )
  })
}
