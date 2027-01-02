import { CLIP_SECONDS, MAX_PHOTO_BYTES, MAX_VIDEO_BYTES } from "@tact/api"
import { Cause, Effect } from "effect"
import { HttpServerRequest, HttpServerResponse } from "effect/http"
import { Accounts } from "../accounts/Accounts.ts"
import { bearerToken } from "../Sessions.ts"
import { cleanJpeg } from "./jpeg.ts"
import { cleanMp4 } from "./mp4.ts"
import { PhotoCheck } from "./PhotoCheck.ts"
import { isLongerThan } from "./photoRoutes.ts"
import { TakenDown } from "./TakenDown.ts"

export const TRY_AI_PATH = "/test/photo-check"

/**
 * Says what the AI thinks of a photo or video, or why it failed, and what the fingerprint of a
 * photo would be. Nothing is stored. Only on a
 * test server, and only for someone who is signed in.
 */
export const tryAi = (isVideo: boolean) =>
  Effect.gen(function* () {
    const { standIn } = yield* PhotoCheck
    const ai = standIn?.ai ?? null
    if (ai === null) return HttpServerResponse.empty({ status: 404 })
    const request = yield* HttpServerRequest.HttpServerRequest
    yield* (yield* Accounts).verify(bearerToken(request.headers))
    if (isLongerThan(isVideo ? MAX_VIDEO_BYTES : MAX_PHOTO_BYTES, request.headers)) {
      return HttpServerResponse.empty({ status: 413 })
    }
    const file = new Uint8Array(yield* request.arrayBuffer)
    const video = isVideo ? cleanMp4(file, CLIP_SECONDS.circle) : null
    const jpeg = isVideo ? null : cleanJpeg(file)
    const answer =
      video !== null
        ? ai.watch(video.bytes, video.seconds)
        : jpeg !== null
          ? ai.look(jpeg.bytes)
          : null
    if (answer === null) return HttpServerResponse.empty({ status: 422 })
    const { fingerprint } = yield* TakenDown
    const made = jpeg === null ? null : yield* fingerprint(jpeg.bytes)
    return yield* answer.pipe(
      Effect.flatMap((answer) => HttpServerResponse.json({ ...answer, fingerprint: made })),
      Effect.catchCause((cause) =>
        Effect.succeed(HttpServerResponse.text(Cause.pretty(cause), { status: 502 })),
      ),
    )
  }).pipe(
    Effect.catchTag(["HttpServerError"], () =>
      Effect.succeed(HttpServerResponse.empty({ status: 400 })),
    ),
  )
