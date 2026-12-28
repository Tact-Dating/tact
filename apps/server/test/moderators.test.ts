import { assert, describe, it } from "@effect/vitest"
import { Effect, Redacted } from "effect"
import { Headers } from "effect/http"
import { afterAll, beforeAll, vi } from "vitest"
import { ACCESS_HEADER, readModerators, throughAccess } from "../src/safety/moderators.ts"

// The real check of what Cloudflare Access sends. Only its published keys are ours here.
const CERTS = "https://tact.cloudflareaccess.com/cdn-cgi/access/certs"
const algorithm = {
  name: "RSASSA-PKCS1-v1_5",
  hash: "SHA-256",
  modulusLength: 2048,
  publicExponent: new Uint8Array([1, 0, 1]),
}
const makeKeys = () => crypto.subtle.generateKey(algorithm, true, ["sign", "verify"])
let ours: CryptoKeyPair
let strange: CryptoKeyPair
let isDown = false

beforeAll(async () => {
  ours = await makeKeys()
  strange = await makeKeys()
  const jwk = await crypto.subtle.exportKey("jwk", ours.publicKey)
  const answer = JSON.stringify({ keys: [{ ...jwk, kid: "test", alg: "RS256", use: "sig" }] })
  vi.stubGlobal("fetch", async (input: string | URL | Request) => {
    const url = input instanceof Request ? input.url : String(input)
    if (url !== CERTS) throw new Error(`Unexpected call: ${url}`)
    return isDown
      ? new Response(null, { status: 503 })
      : new Response(answer, { headers: { "content-type": "application/json" } })
  })
})
afterAll(() => vi.unstubAllGlobals())

const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url")

const proofOf = (claims: Record<string, unknown> = {}, key = ours.privateKey) =>
  Effect.promise(async () => {
    const now = Math.floor(Date.now() / 1000)
    const body = [
      encode({ alg: "RS256", kid: "test", typ: "JWT" }),
      encode({
        iss: "https://tact.cloudflareaccess.com",
        aud: ["the-page"],
        email: "Ola@example.com",
        iat: now,
        nbf: now,
        exp: now + 600,
        ...claims,
      }),
    ].join(".")
    const signature = await crypto.subtle.sign(algorithm.name, key, new TextEncoder().encode(body))
    return `${body}.${Buffer.from(signature).toString("base64url")}`
  })

const settings = {
  team: "tact",
  audience: "the-page",
  moderators: [{ name: "Ola", email: "ola@example.com" }],
}
const nameOf = (proof: string, changed: Partial<typeof settings> = {}) =>
  throughAccess({ ...settings, ...changed })(Headers.fromInput({ [ACCESS_HEADER]: proof }))

describe("the door of the moderators' page", () => {
  it.effect("opens for a moderator who signed in through Cloudflare Access", () =>
    Effect.gen(function* () {
      const proof = yield* proofOf()
      assert.strictEqual(yield* nameOf(proof), "Ola")
      for (const team of ["tact.cloudflareaccess.com", "https://Tact.cloudflareaccess.com/"]) {
        assert.strictEqual(yield* nameOf(proof, { team: team.toLowerCase() }), "Ola")
      }
    }),
  )

  it.effect("stays closed for everyone else", () =>
    Effect.gen(function* () {
      const hourAgo = Math.floor(Date.now() / 1000) - 3600
      const wrong = {
        "somebody Access let through by mistake": yield* proofOf({ email: "ewa@example.com" }),
        "a program without an email": yield* proofOf({ email: undefined }),
        "another page of the team": yield* proofOf({ aud: ["another-page"] }),
        "another team": yield* proofOf({ iss: "https://evil.cloudflareaccess.com" }),
        "an old sign-in": yield* proofOf({ exp: hourAgo }),
        "a sign-in without an end": yield* proofOf({ exp: undefined }),
        "somebody else's signature": yield* proofOf({}, strange.privateKey),
        "no signature": `${encode({ alg: "none" })}.${encode({ email: "ola@example.com" })}.`,
        nonsense: "nonsense",
        nothing: "",
      }
      for (const [what, proof] of Object.entries(wrong)) {
        assert.isNull(yield* nameOf(proof), what)
      }
      assert.isNull(yield* throughAccess(settings)(Headers.empty))
    }),
  )

  it.effect("stays closed when Access isn't set up, or doesn't answer", () =>
    Effect.gen(function* () {
      const proof = yield* proofOf()
      assert.isNull(yield* nameOf(proof, { team: "" }))
      assert.isNull(yield* nameOf(proof, { team: "evil.example/" }))
      assert.isNull(yield* nameOf(proof, { audience: "" }))
      assert.isNull(yield* nameOf(proof, { moderators: [] }))
      isDown = true
      assert.isNull(yield* nameOf(proof))
      isDown = false
    }),
  )
})

describe("the list of moderators", () => {
  it.effect("has names with addresses, and a mistake doesn't repeat the address", () =>
    Effect.gen(function* () {
      const read = (text: string) => readModerators(Redacted.make(text))
      assert.deepStrictEqual(yield* read(""), [])
      assert.deepStrictEqual(yield* read(" Ola:Ola@example.com, Ewa: ewa@example.com "), [
        { name: "Ola", email: "ola@example.com" },
        { name: "Ewa", email: "ewa@example.com" },
      ])
      for (const wrong of ["secret@example.com", "Ola:secret", "Ola:secret@example.com:x"]) {
        const { message } = yield* Effect.flip(read(wrong))
        assert.include(message, "Entry 1")
        assert.notInclude(message, "secret")
      }
    }),
  )
})
