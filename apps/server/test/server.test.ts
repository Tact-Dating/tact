import { randomUUID } from "node:crypto"
import { readdirSync, readFileSync } from "node:fs"
import * as Cloudflare from "@alchemy.run/cloudflare"
import * as Test from "@alchemy.run/test/Vitest"
import {
  CHAT_SUBPROTOCOL,
  type ChatCommand,
  ChatCommandJson,
  type ChatEvent,
  ChatEventJson,
  chatSocketPath,
  MESSAGE_LIMITS,
  MessageId,
} from "@tact/api"
import { DevRpcs, TEST_USERS } from "@tact/api/dev"
import { localState } from "alchemy"
import { Effect, Layer, Schema } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http"
import { RpcClient, RpcSerialization } from "effect/rpc"
import { expect, afterAll as vitestAfterAll, beforeAll as vitestBeforeAll } from "vitest"

// Runs the real server in workerd, Cloudflare's own runtime. Time can't be moved
// there, so these chats end after a few seconds instead of 24 hours.
const LIFETIME_MS = 4000
vitestBeforeAll(() => {
  process.env.TACT_DEV_CHAT_LIFETIME = `${LIFETIME_MS} millis`
  process.env.TACT_DEV_PORT = "13371"
})
vitestAfterAll(() => {
  delete process.env.TACT_DEV_CHAT_LIFETIME
  delete process.env.TACT_DEV_PORT
})

const { default: Stack } = await import("../alchemy.run.ts")
const { test, beforeAll, afterAll, deploy, destroy } = Test.make({
  providers: Cloudflare.providers(),
  state: localState(),
  dev: true,
  stage: "test",
})
const stack = beforeAll(deploy(Stack), { timeout: 240_000 })
afterAll(destroy(Stack))

const [ania, marek] = TEST_USERS

const clientFor = (url: string, token: string) =>
  RpcClient.make(DevRpcs).pipe(
    Effect.provide(
      RpcClient.layerProtocolHttp({
        url: `${url}/rpc`,
        transformClient: HttpClient.mapRequest(HttpClientRequest.bearerToken(token)),
      }).pipe(Layer.provide([RpcSerialization.layerJson, FetchHttpClient.layer])),
    ),
  )

const connect = async (url: string, chatId: string, token: string) => {
  const events: Array<ChatEvent> = []
  const socket = new WebSocket(`${url.replace("http", "ws")}${chatSocketPath(chatId)}`, [
    CHAT_SUBPROTOCOL,
    token,
  ])
  socket.addEventListener("message", ({ data }) => {
    events.push(Schema.decodeUnknownSync(ChatEventJson)(data))
  })
  // Local workerd holds the connection for 10 seconds after closing it, so this
  // looks for the server's goodbye instead of waiting for the "close" event.
  const closing = () => expect.poll(() => socket.readyState).toBeGreaterThanOrEqual(2)
  await new Promise<void>((resolve, reject) => {
    socket.addEventListener("open", () => resolve())
    socket.addEventListener("error", () => reject(new Error("The server refused the socket")))
  })
  const next = (tag: ChatEvent["_tag"]) =>
    expect.poll(() => events.some((event) => event._tag === tag), { timeout: 10_000 }).toBe(true)
  const send = (command: ChatCommand) => socket.send(Schema.encodeSync(ChatCommandJson)(command))
  return { socket, events, closing, next, send }
}

const say = (text: string): ChatCommand => ({
  _tag: "Send",
  id: MessageId.make(randomUUID()),
  text,
})

test(
  "every Cloudflare resource is named tact-eu-",
  Effect.gen(function* () {
    yield* stack
    // What Alchemy recorded about each resource, so new ones are checked too.
    const folder = new URL("../.alchemy/state/tact-eu/test/", import.meta.url)
    const files = readdirSync(folder).filter((file) => !file.startsWith("__"))
    expect(files.length).toBeGreaterThanOrEqual(2)
    for (const file of files) {
      const { attr } = JSON.parse(readFileSync(new URL(file, folder), "utf8"))
      const names = Object.entries(attr).filter(([key]) => key === "name" || key.endsWith("Name"))
      expect(names, file).not.toEqual([])
      for (const [, name] of names) expect(name, file).toMatch(/^tact-eu-/)
      for (const className of Object.keys(attr.durableObjectNamespaces ?? {})) {
        expect(className).toMatch(/^Tact/)
      }
    }
  }),
)

test(
  "a cancelled first request does not freeze the server",
  Effect.gen(function* () {
    const { url } = yield* stack
    yield* Effect.promise(async () => {
      for (const path of ["/rpc", "/health"]) {
        const cancel = new AbortController()
        const first = fetch(`${url}${path}`, {
          method: path === "/rpc" ? "POST" : "GET",
          signal: cancel.signal,
        }).catch(() => undefined)
        cancel.abort()
        await first
      }
      const response = await fetch(`${url}/health`, { signal: AbortSignal.timeout(10_000) })
      expect(response.status).toBe(200)
    })
    const client = yield* clientFor(url as string, ania.token)
    yield* client.ListChats()
  }).pipe(Effect.scoped),
)

test(
  "two people chat live, and the chat ends for both",
  Effect.gen(function* () {
    const url = (yield* stack).url as string
    const asAnia = yield* clientFor(url, ania.token)
    const asMarek = yield* clientFor(url, marek.token)
    const chat = yield* asAnia.StartTestChat({ with: marek.id })
    expect((yield* asMarek.ListChats()).map((each) => each.id)).toContain(chat.id)

    yield* Effect.promise(async () => {
      const a = await connect(url, chat.id, ania.token)
      const b = await connect(url, chat.id, marek.token)
      await a.next("Opened")
      await b.next("Opened")
      expect(b.events[0]).toMatchObject({ peer: { name: "Ania" }, messages: [] })

      a.send(say("Hi Marek"))
      await b.next("MessageAdded")
      expect(b.events.at(-1)).toMatchObject({ message: { text: "Hi Marek", from: ania.id } })

      await a.next("Ended")
      await b.next("Ended")
      await a.closing()
      await b.closing()

      const late = await connect(url, chat.id, ania.token)
      await late.closing()
      expect(late.events).toEqual([{ _tag: "Ended" }])
    })
    expect((yield* asAnia.ListChats()).map((each) => each.id)).not.toContain(chat.id)
  }).pipe(Effect.scoped),
  60_000,
)

test(
  "a chat both people keep outlives its time",
  Effect.gen(function* () {
    const url = (yield* stack).url as string
    const asAnia = yield* clientFor(url, ania.token)
    const chat = yield* asAnia.StartTestChat({ with: marek.id })
    yield* Effect.promise(async () => {
      const a = await connect(url, chat.id, ania.token)
      const b = await connect(url, chat.id, marek.token)
      a.send(say("Shall we keep this?"))
      a.send({ _tag: "Keep", keep: true })
      b.send({ _tag: "Keep", keep: true })
      await expect
        .poll(() => b.events.at(-1), { timeout: 5000 })
        .toMatchObject({ _tag: "StatusChanged", status: { endsAt: null } })
      await new Promise((resolve) => setTimeout(resolve, LIFETIME_MS + 1000))

      const again = await connect(url, chat.id, marek.token)
      await again.next("Opened")
      expect(again.events[0]).toMatchObject({
        status: { endsAt: null },
        messages: [{ text: "Shall we keep this?" }],
      })
      for (const each of [a, b, again]) each.socket.close()
    })
    const listed = (yield* asAnia.ListChats()).find((each) => each.id === chat.id)
    expect(listed?.endsAt).toBeNull()
  }).pipe(Effect.scoped),
  60_000,
)

test(
  "a flood of messages stops at the limit, and only its sender is told",
  Effect.gen(function* () {
    const url = (yield* stack).url as string
    const asAnia = yield* clientFor(url, ania.token)
    const chat = yield* asAnia.StartTestChat({ with: marek.id })
    yield* Effect.promise(async () => {
      const a = await connect(url, chat.id, ania.token)
      const b = await connect(url, chat.id, marek.token)
      const { messages } = MESSAGE_LIMITS[0]
      for (let n = 0; n < messages + 5; n++) a.send(say(`${n}`))
      const count = (events: Array<ChatEvent>, tag: ChatEvent["_tag"]) =>
        events.filter((event) => event._tag === tag).length
      await expect.poll(() => count(a.events, "SendRefused")).toBe(5)
      await expect.poll(() => count(b.events, "MessageAdded")).toBe(messages)
      expect(count(b.events, "SendRefused")).toBe(0)
      for (const each of [a, b]) each.socket.close()
    })
  }).pipe(Effect.scoped),
  60_000,
)

test(
  "the server refuses strangers and unreadable messages",
  Effect.gen(function* () {
    const url = (yield* stack).url as string
    const nobody = yield* clientFor(url, "made-up-token")
    const refused = yield* Effect.flip(nobody.ListChats())
    expect(refused._tag).toBe("Unauthorized")
    const asAnia = yield* clientFor(url, ania.token)
    const chat = yield* asAnia.StartTestChat({ with: marek.id })
    yield* Effect.promise(async () => {
      await expect(connect(url, chat.id, "made-up-token")).rejects.toThrow()
      const a = await connect(url, chat.id, ania.token)
      a.socket.send("not a command")
      await a.closing()
      const wrongChat = await connect(url, randomUUID(), ania.token)
      await wrongChat.closing()
      expect(wrongChat.events).toEqual([{ _tag: "Ended" }])
    })
  }).pipe(Effect.scoped),
  60_000,
)
