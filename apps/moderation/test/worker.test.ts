import { MODERATION_HOST, MODERATION_PATH, ModerationRpcs } from "@tact/api/moderation"
import { Effect, Layer } from "effect"
import { FetchHttpClient } from "effect/http"
import { RpcClient, RpcSerialization } from "effect/rpc"
import { expect, it } from "vitest"
import worker from "../src/worker.ts"

const passedOn = async (request: Request) => {
  const seen: Array<string> = []
  const API = {
    fetch: async ({ url, method }: Request) => {
      seen.push(`${method} ${url}`)
      return new Response("[]")
    },
  }
  const { status } = await worker.fetch(request, { API })
  return seen[0] ?? status
}

it("passes on what the page's own client calls", async () => {
  const calls: Array<string | number> = []
  const fetchThroughWorker = async (input: string | URL | Request, init?: RequestInit) => {
    calls.push(await passedOn(new Request(input, init)))
    return new Response("[]")
  }
  const program = Effect.gen(function* () {
    const client = yield* RpcClient.make(ModerationRpcs)
    yield* client.GetQueue()
  }).pipe(
    Effect.scoped,
    Effect.exit,
    Effect.timeoutOption("2 seconds"),
    Effect.provide(
      RpcClient.layerProtocolHttp({ url: `https://page.test${MODERATION_PATH}` }).pipe(
        Layer.provide([RpcSerialization.layerJson, FetchHttpClient.layer]),
      ),
    ),
    Effect.provideService(FetchHttpClient.Fetch, fetchThroughWorker as typeof fetch),
  )
  await Effect.runPromise(program)
  expect(calls[0]).toBe(`POST https://${MODERATION_HOST}${MODERATION_PATH}`)
})

it("passes on pictures, and nothing else", async () => {
  for (const path of ["/photos/a", "/videos/a", "/chats/a/clips/b", "/kept/a/b"]) {
    expect(await passedOn(new Request(`https://page.test${path}`))).toBe(
      `GET https://page.test${path}`,
    )
  }
  expect(await passedOn(new Request("https://page.test/rpc", { method: "POST" }))).toBe(404)
  expect(await passedOn(new Request("https://page.test/photos/a", { method: "PUT" }))).toBe(404)
})
