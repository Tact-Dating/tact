import type { DatabaseSync } from "node:sqlite"
import { type OAuthProvider, verifyProviderIdToken } from "@better-auth/core/oauth2"
import type { D1Database } from "@cloudflare/workers-types"
import { type PhoneNumber, type Provider, type ProviderProof, UserId } from "@tact/api"
import { betterAuth } from "better-auth"
import { Context, Duration, Effect, Layer, Redacted, Schema } from "effect"
import { newUserId } from "../region.ts"

/** Someone who opens Tact at least this often stays signed in. */
const SESSION_LASTS = Duration.days(90)

/** The database as Better Auth wants it: D1 itself, or Node's SQLite in tests. */
export class AuthDatabase extends Context.Service<AuthDatabase, D1Database | DatabaseSync>()(
  "@tact/server/AuthDatabase",
) {}

export interface ReviewerLogin {
  readonly phone: PhoneNumber
  readonly code: Redacted.Redacted<string>
}

export class SignInSettings extends Context.Service<
  SignInSettings,
  {
    readonly secret: Redacted.Redacted<string>
    /** Which apps a token may be made for. Without any, that provider is off. */
    readonly clientIds: { readonly [provider in Provider]: ReadonlyArray<string> }
    /** Lets the numbers in testNumbers.ts in without a text. */
    readonly testNumbers?: boolean
    /** The one login of the store reviewers. It gets no text, and its code never changes. */
    readonly reviewer?: ReviewerLogin | undefined
    /** Development only: checks the stand-in's tokens instead of the real ones. */
    readonly isTestToken?: (provider: Provider, token: string, nonce: string) => boolean
  }
>()("@tact/server/SignInSettings") {}

/** What a token from Google or Apple says about its owner. */
const Claims = Schema.Struct({
  sub: Schema.String.check(Schema.isMinLength(1)),
  email: Schema.optionalKey(Schema.String),
  // Apple sends this one as text.
  email_verified: Schema.optionalKey(Schema.Union([Schema.Boolean, Schema.String])),
})
const decodeClaims = Schema.decodeUnknownOption(Schema.fromJsonString(Claims))

export interface ProviderLogin {
  readonly id: string
  /** Only when the provider has checked that it is theirs. */
  readonly email: string | null
}

/** base64url has no characters that a WebSocket subprotocol would refuse. */
const toBase64url = (base64: string) =>
  base64.replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "")

const fromBase64url = (text: string) => {
  const base64 = text.replaceAll("-", "+").replaceAll("_", "/")
  return base64.padEnd(Math.ceil(base64.length / 4) * 4, "=")
}

const readBase64url = (text: string) =>
  new TextDecoder().decode(Uint8Array.from(atob(fromBase64url(text)), (char) => char.charCodeAt(0)))

const sha256Hex = async (text: string) =>
  Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))),
    (byte) => byte.toString(16).padStart(2, "0"),
  ).join("")

/**
 * Better Auth keeps the users and sessions, and checks what Google and Apple
 * say. Its own web pages and sign-in calls are not used, because they open an
 * account as soon as a login is proven, and our rules have to come in between.
 */
export class Auth extends Context.Service<
  Auth,
  {
    /** `null` when the provider did not make this token, for us, for this try. */
    readonly readProof: (
      proof: ProviderProof,
    ) => Effect.Effect<ProviderLogin | null | "unavailable">
    readonly createUser: Effect.Effect<UserId>
    /** Returns the token for the phone. The database alone is not enough to make one. */
    readonly openSession: (userId: UserId) => Effect.Effect<string>
    readonly readSession: (
      token: string,
    ) => Effect.Effect<{ readonly id: string; readonly userId: UserId } | null>
    readonly closeSession: (token: string) => Effect.Effect<void>
  }
>()("@tact/server/Auth") {
  // Built for each request: Workers can't share a pending promise between two.
  static readonly layer = Layer.effect(
    Auth,
    Effect.gen(function* () {
      const settings = yield* SignInSettings
      const secret = Redacted.value(settings.secret)
      const provider = (name: Provider) => ({
        clientId: [...settings.clientIds[name]],
        audience: [...settings.clientIds[name]],
        ...(settings.isTestToken && {
          verifyIdToken: async (token: string, nonce = "") =>
            settings.isTestToken?.(name, token, nonce) ?? false,
        }),
      })

      const auth = betterAuth({
        baseURL: "https://not-used.invalid",
        secret,
        database: yield* AuthDatabase,
        telemetry: { enabled: false },
        logger: { level: "error" },
        rateLimit: { enabled: false },
        advanced: {
          ipAddress: { disableIpTracking: true },
          database: {
            // It would read the whole schema again on every request.
            validateSchema: false,
            generateId: ({ model }) => (model === "user" ? newUserId() : crypto.randomUUID()),
          },
        },
        session: {
          expiresIn: Duration.toSeconds(SESSION_LASTS),
          updateAge: Duration.toSeconds(Duration.days(1)),
        },
        socialProviders: { google: provider("google"), apple: provider("apple") },
      })
      const context = yield* Effect.promise(() => auth.$context)

      const signingKey = yield* Effect.promise(() =>
        crypto.subtle.importKey(
          "raw",
          new TextEncoder().encode(secret),
          { name: "HMAC", hash: "SHA-256" },
          false,
          ["sign"],
        ),
      )
      const sign = async (token: string) => {
        const signature = await crypto.subtle.sign(
          "HMAC",
          signingKey,
          new TextEncoder().encode(token),
        )
        return `${token}.${toBase64url(btoa(String.fromCharCode(...new Uint8Array(signature))))}`
      }

      const cookieName = context.authCookies.sessionToken.name
      const readSession = (signed: string) =>
        Effect.promise(async () => {
          // Better Auth reads sessions from its own signed cookie, so the token is
          // put back into that form. It checks the signature and the age.
          const [token = "", signature = ""] = signed.split(".")
          const cookie = encodeURIComponent(`${token}.${fromBase64url(signature)}`)
          const found = await auth.api.getSession({
            headers: new Headers({ cookie: `${cookieName}=${cookie}` }),
          })
          if (found === null) return null
          return { id: found.session.id, userId: UserId.make(found.user.id) }
        })

      return Auth.of({
        readProof: ({ provider: name, idToken, nonce }) =>
          Effect.promise(async () => {
            const provider = context.socialProviders.find((each) => each.id === name)
            if (provider === undefined || settings.clientIds[name].length === 0) {
              return "unavailable"
            }
            // The token holds the hash of the nonce. Whoever only sees the token
            // can't use it, because they don't know what was hashed.
            const genuine = await verifyProviderIdToken(
              provider as OAuthProvider,
              idToken,
              await sha256Hex(nonce),
            )
            if (!genuine) return null
            const claims = decodeClaims(readBase64url(idToken.split(".")[1] ?? ""))
            if (claims._tag === "None") return null
            const { sub, email, email_verified } = claims.value
            const verified = email_verified === true || email_verified === "true"
            return { id: sub, email: verified && email ? email.toLowerCase() : null }
          }),

        // Better Auth insists on a name and an email. We never tell it the real ones.
        createUser: Effect.promise(async () => {
          const user = await context.internalAdapter.createUser(
            { name: "", email: `${crypto.randomUUID()}@not-used.invalid`, emailVerified: false },
            { method: "tact" },
          )
          return UserId.make(user.id)
        }),

        openSession: (userId) =>
          Effect.promise(async () => {
            const session = await context.internalAdapter.createSession(userId)
            return sign(session.token)
          }),
        readSession,
        closeSession: (token) =>
          Effect.promise(() =>
            context.internalAdapter.deleteSession(token.slice(0, token.lastIndexOf("."))),
          ),
      })
    }),
  )
}
