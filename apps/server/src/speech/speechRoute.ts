import type { ReadWriteBucketClient } from "@alchemy.run/cloudflare/R2"
import { SPEECH_FILES, speechPath } from "@tact/api"
import type { RuntimeContext } from "alchemy/RuntimeContext"
import { Effect } from "effect"
import { HttpServerRequest, HttpServerResponse } from "effect/http"
import { Accounts } from "../accounts/Accounts.ts"
import { readFile } from "../Files.ts"
import { readParts } from "../profiles/Photos.ts"
import { sendParts } from "../profiles/photoRoutes.ts"
import { bearerToken } from "../Sessions.ts"

/** The files are too big for the server to hold one as a whole. */
const PART = 1_000_000

/**
 * GET loads a file that a phone needs to write down speech. The workflow "Speech" puts them into the
 * bucket. Only for people with an account, so that nobody else uses us to get them. Undefined for
 * every other address.
 */
export const speechRoute = (method: string, url: URL, bucket: ReadWriteBucketClient) => {
  const file = SPEECH_FILES.find((each) => speechPath(each) === url.pathname)
  if (method !== "GET" || file === undefined) return undefined
  const key = speechPath(file).slice(1)
  return Effect.gen(function* () {
    const runtime = yield* Effect.context<RuntimeContext>()
    const { headers } = yield* HttpServerRequest.HttpServerRequest
    yield* (yield* Accounts).verify(bearerToken(headers))
    const about = yield* Effect.orDie(bucket.head(key))
    if (about === null) return HttpServerResponse.empty({ status: 404 })
    const get = (at: number) =>
      readFile(bucket, key, { at, size: PART }).pipe(
        Effect.timeout("20 seconds"),
        Effect.orDie,
        Effect.provideContext(runtime),
      )
    return yield* sendParts(
      { length: about.size, read: (first, last) => readParts(PART, first, last, get) },
      {
        contentType: "application/gzip",
        headers: { "cache-control": "private, max-age=86400, immutable" },
      },
    )
  })
}
