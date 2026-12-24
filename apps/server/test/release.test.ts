import { fileURLToPath } from "node:url"
import * as Cloudflare from "@alchemy.run/cloudflare"
import * as Test from "@alchemy.run/test/Vitest"
import { CHAT_SUBPROTOCOL, chatSocketPath } from "@tact/api"
import { TEST_USERS } from "@tact/api/dev"
import * as Alchemy from "alchemy"
import { Effect } from "effect"
import { rolldown } from "rolldown"
import { expect } from "vitest"
import { STACK_NAME } from "../src/region.ts"
import ReleaseWorker from "../src/worker.ts"

// The server that gets deployed, run on this computer.
const Stack = Alchemy.Stack(
  STACK_NAME,
  { providers: Cloudflare.providers(), state: Alchemy.localState() },
  Effect.gen(function* () {
    const worker = yield* ReleaseWorker
    return { url: worker.url }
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
  "the released server knows no test users",
  Effect.gen(function* () {
    const { url } = yield* stack
    yield* Effect.promise(async () => {
      const [ania] = TEST_USERS
      const call = (tag: string, payload: unknown) =>
        fetch(`${url}/rpc`, {
          method: "POST",
          headers: { authorization: `Bearer ${ania.token}`, "content-type": "application/json" },
          body: JSON.stringify({ _tag: "Request", id: "1", tag, payload, headers: [] }),
        }).then((response) => response.text())
      expect(await call("ListChats", null)).toContain("Unauthorized")
      expect(await call("StartTestChat", { with: TEST_USERS[1].id })).not.toContain("Success")

      const socket = new WebSocket(
        `${url?.replace("http", "ws")}${chatSocketPath(crypto.randomUUID())}`,
        [CHAT_SUBPROTOCOL, ania.token],
      )
      const outcome = await new Promise((resolve) => {
        socket.addEventListener("open", () => resolve("open"))
        socket.addEventListener("error", () => resolve("refused"))
      })
      expect(outcome).toBe("refused")
    })
  }),
)
