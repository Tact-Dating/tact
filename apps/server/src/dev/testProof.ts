import type { LoginProof, Provider } from "@tact/api"
import type { TestIdToken } from "@tact/api/dev"
import { Effect } from "effect"

export const sha256 = (text: string) =>
  crypto.subtle
    .digest("SHA-256", new TextEncoder().encode(text))
    .then((bytes) => Buffer.from(bytes).toString("hex"))

const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url")

/** The login that the stand-in for Google or Apple gives out. */
export const testProof = (provider: Provider, email: string, over: { nonce?: string } = {}) =>
  Effect.promise(async (): Promise<LoginProof> => {
    const nonce = crypto.randomUUID()
    const claims: typeof TestIdToken.Type = {
      iss: "tact-test-provider",
      provider,
      sub: Buffer.from(email).toString("hex"),
      email,
      email_verified: true,
      nonce: over.nonce ?? (await sha256(nonce)),
    }
    return { _tag: "Provider", provider, nonce, idToken: `${encode({})}.${encode(claims)}.x` }
  })
