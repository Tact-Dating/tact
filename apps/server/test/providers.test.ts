import { assert, it } from "@effect/vitest"
import type { LoginProof, Provider } from "@tact/api"
import { Effect } from "effect"
import { afterAll, beforeAll, vi } from "vitest"
import { sha256 } from "../src/dev/testProof.ts"
import { reasonOf, startAccounts } from "./startAccounts.ts"

// The real check of Google's and Apple's tokens. Only their published keys are
// ours here, so that these tests can sign tokens.
const ISSUER = { google: "https://accounts.google.com", apple: "https://appleid.apple.com" }
const CLIENTS = { google: ["tact-on-google"], apple: ["com.tact.app", "com.tact.web"] }

const algorithm = {
  name: "RSASSA-PKCS1-v1_5",
  hash: "SHA-256",
  modulusLength: 2048,
  publicExponent: new Uint8Array([1, 0, 1]),
}
const makeKeys = () => crypto.subtle.generateKey(algorithm, true, ["sign", "verify"])
let ours: CryptoKeyPair
let strange: CryptoKeyPair

beforeAll(async () => {
  ours = await makeKeys()
  strange = await makeKeys()
  const jwk = await crypto.subtle.exportKey("jwk", ours.publicKey)
  const answer = JSON.stringify({ keys: [{ ...jwk, kid: "test", alg: "RS256", use: "sig" }] })
  vi.stubGlobal("fetch", async (input: string | URL | Request) => {
    const url = input instanceof Request ? input.url : String(input)
    if (!/googleapis\.com|appleid\.apple\.com/.test(url)) throw new Error(`Unexpected call: ${url}`)
    return new Response(answer, { headers: { "content-type": "application/json" } })
  })
})
afterAll(() => vi.unstubAllGlobals())

const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url")

const proofFrom = (
  provider: Provider,
  claims: Record<string, unknown> = {},
  key?: CryptoKey,
): Effect.Effect<LoginProof> =>
  Effect.promise(async () => {
    const nonce = crypto.randomUUID()
    const now = Math.floor(Date.now() / 1000)
    const body = [
      encode({ alg: "RS256", kid: "test", typ: "JWT" }),
      encode({
        iss: ISSUER[provider],
        aud: CLIENTS[provider].at(-1),
        sub: "someone",
        email: "ania@example.com",
        email_verified: true,
        name: "Ania Nowak",
        picture: "https://example.com/ania.jpg",
        nonce: await sha256(nonce),
        iat: now,
        exp: now + 600,
        ...claims,
      }),
    ].join(".")
    const signature = await crypto.subtle.sign(
      algorithm.name,
      key ?? ours.privateKey,
      new TextEncoder().encode(body),
    )
    const idToken = `${body}.${Buffer.from(signature).toString("base64url")}`
    return { _tag: "Provider", provider, idToken, nonce }
  })

const start = startAccounts({ clientIds: CLIENTS })

for (const provider of ["google", "apple"] as const) {
  it.effect(`accepts a genuine login from ${provider} and keeps no real name`, () =>
    Effect.gen(function* () {
      const { accounts, signInWith, sql } = yield* start
      const first = yield* signInWith(yield* proofFrom(provider))
      const again = yield* accounts.signIn(yield* proofFrom(provider))
      assert.strictEqual(again.me.id, first.userId)
      const stored = [yield* sql`SELECT * FROM "user"`, yield* sql`SELECT * FROM "account"`]
      assert.notMatch(JSON.stringify(stored), /Nowak|ania\.jpg|ania@/)
    }).pipe(Effect.scoped),
  )

  it.effect(`refuses everything that is not a login from ${provider} for Tact`, () =>
    Effect.gen(function* () {
      const { accounts, count } = yield* start
      const hourAgo = Math.floor(Date.now() / 1000) - 3600
      const wrong = {
        "another app": yield* proofFrom(provider, { aud: "another-app" }),
        "another issuer": yield* proofFrom(provider, { iss: "https://evil.example" }),
        "an old token": yield* proofFrom(provider, { iat: hourAgo - 600, exp: hourAgo }),
        "another try": yield* proofFrom(provider, { nonce: "seen elsewhere" }),
        "no nonce": yield* proofFrom(provider, { nonce: undefined }),
        "another key": yield* proofFrom(provider, {}, strange.privateKey),
      }
      for (const [why, proof] of Object.entries(wrong)) {
        assert.strictEqual(yield* reasonOf(accounts.signIn(proof)), "notVerified", why)
      }
      assert.strictEqual(yield* count("user"), 0)
    }).pipe(Effect.scoped),
  )
}

it.effect("trusts an email only when the provider checked it", () =>
  Effect.gen(function* () {
    const { accounts, signInWith } = yield* start
    yield* signInWith(yield* proofFrom("google"))
    // Apple writes this one as text.
    const unchecked = yield* proofFrom("apple", { email_verified: "false" })
    yield* accounts.signIn(unchecked)
    const checked = yield* proofFrom("apple", { sub: "other", email_verified: "true" })
    assert.strictEqual(yield* reasonOf(accounts.signIn(checked)), "otherWay")
  }).pipe(Effect.scoped),
)

it.effect("a provider without our client id is off", () =>
  Effect.gen(function* () {
    const { accounts } = yield* startAccounts({ clientIds: { google: [], apple: [] } })
    assert.strictEqual(yield* reasonOf(accounts.signIn(yield* proofFrom("google"))), "unavailable")
  }).pipe(Effect.scoped),
)
