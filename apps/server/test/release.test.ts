import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import * as Cloudflare from "@alchemy.run/cloudflare"
import * as Test from "@alchemy.run/test/Vitest"
import {
  APP_LEVEL,
  APP_LEVEL_HEADER,
  CHAT_SUBPROTOCOL,
  type ChatEvent,
  ChatEventJson,
  ChatId,
  chatSocketPath,
  INBOX_PATH,
  type InboxEvent,
  InboxEventJson,
  PROVIDER_RETURN_PATH,
} from "@tact/api"
import { TEST_MODERATOR_KEY, TEST_PROVIDER_PATH } from "@tact/api/dev"
import { MODERATION_PATH } from "@tact/api/moderation"
import * as Alchemy from "alchemy"
import { Effect, Schema } from "effect"
import { rolldown } from "rolldown"
import { expect, afterAll as vitestAfterAll, beforeAll as vitestBeforeAll } from "vitest"
import { testProof } from "../src/dev/testProof.ts"
import { moderationPage } from "../src/ModerationPage.ts"
import { TRY_AI_PATH } from "../src/profiles/tryAi.ts"
import { newChatId, newUserId, STACK_NAME } from "../src/region.ts"
import { sitePage } from "../src/SitePage.ts"
import ReleaseWorker from "../src/worker.ts"
import { phoneOf } from "./startAccounts.ts"

// Stands for what `vite build` makes.
const builtPage = mkdtempSync(join(tmpdir(), "moderation-"))
writeFileSync(join(builtPage, "index.html"), "<!doctype html><title>The page</title>")

// And this for the landing page.
const builtSite = mkdtempSync(join(tmpdir(), "site-"))
mkdirSync(join(builtSite, "en/i"), { recursive: true })
writeFileSync(join(builtSite, "en/i/index.html"), "<!doctype html><title>Invited</title>")
writeFileSync(join(builtSite, "_headers"), "/*\n  X-Robots-Tag: noindex\n")

// Google, Apple and texts are left out, so those are all off.
vitestBeforeAll(() => {
  process.env.TACT_AUTH_SECRET = "a-secret-that-is-only-used-in-these-tests"
  process.env.TACT_TEST_NUMBERS = "yes"
  process.env.TACT_ACCESS_TEAM = "tact"
  process.env.TACT_ACCESS_AUD = "the-moderators-page"
  process.env.TACT_MODERATORS = "Ola:ola@example.com"
  process.env.TACT_REVIEWER_LOGIN = "+48107654321:482913"
})
vitestAfterAll(() => {
  delete process.env.TACT_AUTH_SECRET
  delete process.env.TACT_TEST_NUMBERS
  delete process.env.TACT_ACCESS_TEAM
  delete process.env.TACT_ACCESS_AUD
  delete process.env.TACT_MODERATORS
  delete process.env.TACT_REVIEWER_LOGIN
})

// The server that gets deployed, run on this computer.
const Stack = Alchemy.Stack(
  STACK_NAME,
  { providers: Cloudflare.providers(), state: Alchemy.localState() },
  Effect.gen(function* () {
    const worker = yield* ReleaseWorker
    const page = yield* moderationPage(worker, builtPage)
    const site = yield* sitePage(builtSite)
    return { url: worker.url, page: page.url, site: site.url }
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

const fromApp = { "content-type": "application/json", [APP_LEVEL_HEADER]: `${APP_LEVEL}` }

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
          headers: { ...fromApp, authorization: "Bearer made-up" },
          body: JSON.stringify({ _tag: "Request", id: "1", tag, payload, headers: [] }),
        }).then((response) => response.text())
      const phone = phoneOf(1)
      expect(await call("ListChats", null)).toContain("Unauthorized")
      expect(await call("SignIn", { proof })).toContain("unavailable")
      expect(await call("SendCode", { phone, language: "pl" })).toContain("unavailable")
      expect(await call("ReadTestText", { ending: phone.slice(-3) })).not.toContain("Success")
      expect(await call("StartTestChat", { with: newUserId() })).not.toContain("Success")
      expect((await fetch(`${url}${TEST_PROVIDER_PATH}`)).status).toBe(404)
      // Only with the AI and the stand-in.
      expect((await fetch(`${url}${TRY_AI_PATH}`, { method: "PUT", body: "x" })).status).toBe(404)
      // Calls of moderators only come through their page.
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
        expect(answer.status).toBe(404)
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
          headers: fromApp,
          body: JSON.stringify({ _tag: "Request", id: "1", tag, payload, headers: [] }),
        }).then((response) => response.text())
      const phone = "+48100000003"
      const signIn = (code: string) => call("SignIn", { proof: { _tag: "Phone", phone, code } })
      expect(await call("SendCode", { phone, language: "pl" })).toContain("Success")
      expect(await signIn("300005")).toContain("banned")
      expect(await signIn("300002")).toContain('"measure":"closed"')
      expect(await signIn("300001")).toContain("birthDate")
    })
  }),
)

test(
  "store reviewers find people and a chat in every state, also the second time",
  Effect.gen(function* () {
    const { url } = yield* stack
    yield* Effect.promise(async () => {
      const call = async (tag: string, payload: unknown, token = "") => {
        const response = await fetch(`${url}/rpc`, {
          method: "POST",
          headers: { ...fromApp, authorization: `Bearer ${token}` },
          body: JSON.stringify({ _tag: "Request", id: "1", tag, payload, headers: [] }),
        })
        const [answer] = await response.json()
        expect(answer.exit._tag).toBe("Success")
        return answer.exit.value
      }
      const phone = "+48107654321"
      const review = async () => {
        await call("SendCode", { phone, language: "en" })
        const { token, me } = await call("SignIn", {
          proof: { _tag: "Phone", phone, code: "482913" },
        })
        expect(me).toMatchObject({ name: "Sam", next: null, hasProfile: true })

        const { people } = await call("GetFeed", null, token)
        expect(people).toHaveLength(5)
        expect(await call("ListInvited", null, token)).toHaveLength(1)
        const picture = await fetch(`${url}${people[0].photos[0].path}`)
        expect(picture.headers.get("content-type")).toBe("image/jpeg")
        expect((await picture.arrayBuffer()).byteLength).toBeGreaterThan(10_000)

        const chats: ReadonlyArray<{ id: string; peer: { id: string; name: string } }> = await call(
          "ListChats",
          null,
          token,
        )
        const socket = new WebSocket(`${url?.replace("http", "ws")}${INBOX_PATH}`, [
          CHAT_SUBPROTOCOL,
          token,
        ])
        const inbox = await new Promise<InboxEvent>((resolve) => {
          socket.addEventListener("message", ({ data }) =>
            resolve(Schema.decodeUnknownSync(InboxEventJson)(data)),
          )
        })
        socket.close()
        const news = inbox._tag === "Inbox" ? inbox.chats : []
        expect(news).toHaveLength(chats.length)
        const hoursLeft = (endsAt: number | null) =>
          endsAt === null ? null : Math.round((endsAt - Date.now()) / 360_000) / 10
        const states = chats.map(({ id, peer }) => {
          const { unread, isNew, yourTurn, saidGoodbye, endsAt } =
            news.find((each) => each.id === id) ?? expect.fail(`Nothing about ${peer.name}`)
          return [peer.name, unread, isNew, yourTurn, saidGoodbye, hoursLeft(endsAt)]
        })
        expect(states).toEqual([
          // Opened with a diamond note, which waits for an answer.
          ["Demo Hania", 1, true, true, false, 24],
          ["Demo Kinga", 2, true, true, false, 24],
          ["Demo Tomek", 0, false, true, false, 2.7],
          ["Demo Lena", 0, false, false, false, 24],
          // Asks for a date, which counts as something new.
          ["Demo Adam", 1, false, false, false, null],
          ["Demo Iga", 0, false, false, true, 24],
        ])
        return { token, people, chats }
      }
      const { token, people, chats } = await review()
      const filesOf = async (name: string) => {
        const chat = chats.find(({ peer }) => peer.name === name) ?? expect.fail(name)
        const socket = new WebSocket(
          `${url?.replace("http", "ws")}${chatSocketPath(ChatId.make(chat.id))}`,
          [CHAT_SUBPROTOCOL, token],
        )
        const opened = await new Promise<ChatEvent>((resolve) => {
          socket.addEventListener("message", ({ data }) =>
            resolve(Schema.decodeUnknownSync(ChatEventJson)(data)),
          )
        })
        socket.close()
        const messages = opened._tag === "Opened" ? opened.messages : []
        return messages.flatMap(({ photo, clip }) => photo ?? clip ?? [])
      }
      const [photo] = await filesOf("Demo Adam")
      const [voice] = await filesOf("Demo Lena")
      expect(voice).toMatchObject({ kind: "voice", words: expect.stringContaining("talking dog") })
      for (const [file, type] of [
        [photo, "image/jpeg"],
        [voice, "audio/mp4"],
      ] as const) {
        const loaded = await fetch(`${url}${file?.path}`)
        expect(loaded.headers.get("content-type")).toBe(type)
        expect((await loaded.arrayBuffer()).byteLength).toBeGreaterThan(10_000)
      }
      expect((await call("GetDiamonds", null, token)).balance).toBe(5)

      const { match } = await call("Like", { id: people[0].id }, token)
      expect(match.peer.name).toMatch(/^Demo /)
      const [one, another] = chats.map(({ peer }) => peer.id)
      await call("Block", { id: one }, token)
      await call("Report", { id: another, reason: "fake", note: "" }, token)
      expect(await call("ListBlocked", null, token)).toHaveLength(2)
      expect(await call("ListChats", null, token)).toHaveLength(chats.length - 1)
      await review()
    })
  }),
  30_000,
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

      const call = (path: string, headers: Record<string, string> = {}) =>
        fetch(`${page}${path}`, {
          method: "POST",
          headers: { ...headers, "content-type": "application/json" },
          body: JSON.stringify({
            _tag: "Request",
            id: "1",
            tag: "GetQueue",
            payload: null,
            headers: [],
          }),
        })
      // They reach the server, and without a proof from Cloudflare Access it lets nobody in.
      const madeUp = { "cf-access-jwt-assertion": "a.b.c" }
      const ofDevelopment = { authorization: `Bearer ${TEST_MODERATOR_KEY}` }
      for (const headers of [{}, madeUp, ofDevelopment]) {
        expect(await (await call(MODERATION_PATH, headers)).text()).toContain("Unauthorized")
      }
      expect((await call("/rpc")).status).toBe(404)
      expect((await fetch(`${page}/health`)).status).toBe(404)
    })
  }),
)

test(
  "the landing page is there for invitations, with its own headers",
  Effect.gen(function* () {
    const { site } = yield* stack
    yield* Effect.promise(async () => {
      const shown = await fetch(`${site}/en/i/`)
      expect(await shown.text()).toContain("Invited")
      expect(shown.headers.get("x-robots-tag")).toBe("noindex")
    })
  }),
)
