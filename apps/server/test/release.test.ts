import { mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import * as Cloudflare from "@alchemy.run/cloudflare"
import * as Test from "@alchemy.run/test/Vitest"
import { CHAT_SUBPROTOCOL, chatSocketPath, PROVIDER_RETURN_PATH } from "@tact/api"
import { TEST_MODERATOR_KEY, TEST_PROVIDER_PATH } from "@tact/api/dev"
import { MODERATION_PATH } from "@tact/api/moderation"
import * as Alchemy from "alchemy"
import { Effect } from "effect"
import { rolldown } from "rolldown"
import { expect, afterAll as vitestAfterAll, beforeAll as vitestBeforeAll } from "vitest"
import { testProof } from "../src/dev/testProof.ts"
import { moderationPage } from "../src/ModerationPage.ts"
import { newChatId, newUserId, STACK_NAME } from "../src/region.ts"
import ReleaseWorker from "../src/worker.ts"
import { phoneOf } from "./startAccounts.ts"

const MODERATOR_KEY = "a-key-that-is-only-used-in-these-tests"

// Stands for what `vite build` makes.
const builtPage = mkdtempSync(join(tmpdir(), "moderation-"))
writeFileSync(join(builtPage, "index.html"), "<!doctype html><title>The page</title>")

// Google, Apple and texts are left out, so those are all off.
vitestBeforeAll(() => {
  process.env.TACT_AUTH_SECRET = "a-secret-that-is-only-used-in-these-tests"
  process.env.TACT_TEST_NUMBERS = "yes"
  process.env.TACT_MODERATOR_KEYS = `Ola:${MODERATOR_KEY}`
})
vitestAfterAll(() => {
  delete process.env.TACT_AUTH_SECRET
  delete process.env.TACT_TEST_NUMBERS
  delete process.env.TACT_MODERATOR_KEYS
})

// The server that gets deployed, run on this computer.
const Stack = Alchemy.Stack(
  STACK_NAME,
  { providers: Cloudflare.providers(), state: Alchemy.localState() },
  Effect.gen(function* () {
    const worker = yield* ReleaseWorker
    const page = yield* moderationPage(worker, builtPage)
    return { url: worker.url, page: page.url }
  }),
)

const { test, beforeAll, afterAll, deploy, destroy } = Test.make({
  providers: Cloudflare.providers(),
  state: Alchemy.localState(),
  dev: true,
  stage: "test-release",
})
const stack = beforeAll(deploy(Stack), { timeout: 240_000 })
afterAll(destroy(Stack))

test(
  "the released server contains no development code",
  Effect.promise(async () => {
    const bundle = await rolldown({
      input: fileURLToPath(new URL("../src/worker.ts", import.meta.url)),
      platform: "node",
      external: /^cloudflare:/,
      logLevel: "silent",
    })
    const { output } = await bundle.generate()
    const modules = output.flatMap((chunk) => (chunk.type === "chunk" ? chunk.moduleIds : []))
    expect(modules.some((id) => id.endsWith("apps/server/src/worker.ts"))).toBe(true)
    expect(
      modules.filter((id) => /apps\/server\/src\/dev\/|packages\/api\/src\/dev\.ts/.test(id)),
    ).toEqual([])
  }),
  60_000,
)

test(
  "the released server takes no test logins",
  Effect.gen(function* () {
    const { url } = yield* stack
    const proof = yield* testProof("google", "ania@example.com")
    yield* Effect.promise(async () => {
      const call = (tag: string, payload: unknown) =>
        fetch(`${url}/rpc`, {
          method: "POST",
          headers: { authorization: "Bearer made-up", "content-type": "application/json" },
          body: JSON.stringify({ _tag: "Request", id: "1", tag, payload, headers: [] }),
        }).then((response) => response.text())
      const phone = phoneOf(1)
      expect(await call("ListChats", null)).toContain("Unauthorized")
      expect(await call("SignIn", { proof })).toContain("unavailable")
      expect(await call("SendCode", { phone, language: "pl" })).toContain("unavailable")
      expect(await call("ReadTestText", { ending: phone.slice(-3) })).not.toContain("Success")
      expect(await call("StartTestChat", { with: newUserId() })).not.toContain("Success")
      expect((await fetch(`${url}${TEST_PROVIDER_PATH}`)).status).toBe(404)
      // Calls of moderators need the key of one of them.
      for (const key of ["", TEST_MODERATOR_KEY]) {
        const answer = await fetch(`${url}${MODERATION_PATH}`, {
          method: "POST",
          headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
          body: JSON.stringify({
            _tag: "Request",
            id: "1",
            tag: "GetQueue",
            payload: null,
            headers: [],
          }),
        })
        expect(await answer.text()).toContain("Unauthorized")
      }

      const socket = new WebSocket(`${url?.replace("http", "ws")}${chatSocketPath(newChatId())}`, [
        CHAT_SUBPROTOCOL,
        "made-up",
      ])
      const outcome = await new Promise((resolve) => {
        socket.addEventListener("open", () => resolve("open"))
        socket.addEventListener("error", () => resolve("refused"))
      })
      expect(outcome).toBe("refused")
    })
  }),
)

test(
  "the released server lets test numbers in when they are switched on",
  Effect.gen(function* () {
    const { url } = yield* stack
    yield* Effect.promise(async () => {
      const call = (tag: string, payload: unknown) =>
        fetch(`${url}/rpc`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ _tag: "Request", id: "1", tag, payload, headers: [] }),
        }).then((response) => response.text())
      const phone = "+48100000003"
      const signIn = (code: string) => call("SignIn", { proof: { _tag: "Phone", phone, code } })
      expect(await call("SendCode", { phone, language: "pl" })).toContain("Success")
      expect(await signIn("300002")).toContain("banned")
      expect(await signIn("300001")).toContain("birthDate")
    })
  }),
)

test(
  "the released server sends a login only to our app",
  Effect.gen(function* () {
    const { url } = yield* stack
    yield* Effect.promise(async () => {
      const back = (returnUrl: string) =>
        fetch(`${url}${PROVIDER_RETURN_PATH}`, {
          method: "POST",
          body: new URLSearchParams({ state: `secret.${returnUrl}`, id_token: "a.b.c" }),
          redirect: "manual",
        }).then((response) => response.status)
      expect(await back("tact://signin")).toBe(303)
      for (const wrong of ["https://evil.example", "tact://signin.evil", "http://localhost:8081"]) {
        expect(await back(wrong)).toBe(400)
      }
    })
  }),
)

test(
  "the moderators' page passes on its own calls and nothing else",
  Effect.gen(function* () {
    const { page } = yield* stack
    yield* Effect.promise(async () => {
      const shown = await fetch(`${page}/`)
      expect(await shown.text()).toContain("The page")
      expect(shown.headers.get("content-security-policy")).toContain("frame-ancestors 'none'")

      const call = (path: string, key: string) =>
        fetch(`${page}${path}`, {
          method: "POST",
          headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
          body: JSON.stringify({
            _tag: "Request",
            id: "1",
            tag: "GetQueue",
            payload: null,
            headers: [],
          }),
        })
      expect(await (await call(MODERATION_PATH, MODERATOR_KEY)).text()).toContain("Ola")
      expect(await (await call(MODERATION_PATH, "guess")).text()).toContain("Unauthorized")
      expect((await call("/rpc", MODERATOR_KEY)).status).toBe(404)
      expect((await fetch(`${page}/health`)).status).toBe(404)
    })
  }),
)
