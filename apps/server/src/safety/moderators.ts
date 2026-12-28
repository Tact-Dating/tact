import { Unauthorized } from "@tact/api"
import { CurrentModerator, ModeratorAuthentication } from "@tact/api/moderation"
import { Effect, Layer, Redacted, Schema } from "effect"
import type { Headers } from "effect/http"
import { createRemoteJWKSet, jwtVerify } from "jose"

/** Says who is calling, by the name that ends up in the log. Null keeps them out. */
export type ModeratorOf = (headers: Headers.Headers) => Effect.Effect<string | null>

export interface Moderator {
  readonly name: string
  readonly email: string
}

export class BadModerators extends Schema.TaggedError<BadModerators>()("BadModerators", {
  message: Schema.String,
}) {}

/**
 * Reads "name:email, name:email". A mistake stops the deploy, and the message never repeats
 * an address.
 */
export const readModerators = Effect.fnUntraced(function* (text: Redacted.Redacted<string>) {
  const entries = Redacted.value(text)
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry !== "")
  const all: Array<Moderator> = []
  for (const [at, entry] of entries.entries()) {
    const [name = "", email = "", ...rest] = entry.split(":").map((part) => part.trim())
    if (name === "" || !/^[^@\s]+@[^@\s]+$/.test(email) || rest.length > 0) {
      return yield* new BadModerators({
        message: `Entry ${at + 1} of TACT_MODERATORS must be a name, a colon and an email address`,
      })
    }
    all.push({ name, email: email.toLowerCase() })
  }
  return all
})

/** Cloudflare Access puts its proof of who signed in here. */
export const ACCESS_HEADER = "cf-access-jwt-assertion"

/** Takes "tact" as well as the whole address "https://tact.cloudflareaccess.com". */
const addressOfTeam = (team: string) => {
  const name = team.replace(/^https:\/\//, "").replace(/\.cloudflareaccess\.com\/?$/, "")
  return /^[a-z0-9-]+$/i.test(name) ? `https://${name.toLowerCase()}.cloudflareaccess.com` : null
}

/**
 * Lets in whoever signed in through Cloudflare Access and is on our own list. We check its proof
 * ourselves, so the page also stays closed when Access is missing, or lets everyone through.
 * Make it once for each server: it remembers Cloudflare's public keys.
 */
export const throughAccess = (settings: {
  /** The team in Cloudflare's Zero Trust. */
  readonly team: string
  /** The page's audience tag there. */
  readonly audience: string
  readonly moderators: ReadonlyArray<Moderator>
}): ModeratorOf => {
  const issuer = addressOfTeam(settings.team)
  const { audience, moderators } = settings
  // Without an audience, a proof for any other page of the team would count.
  if (issuer === null || audience === "") return () => Effect.succeed(null)
  const keys = createRemoteJWKSet(new URL(`${issuer}/cdn-cgi/access/certs`))
  return (headers) => {
    const proof = headers[ACCESS_HEADER]
    if (proof === undefined) return Effect.succeed(null)
    return Effect.tryPromise(() =>
      jwtVerify(proof, keys, {
        issuer,
        audience,
        algorithms: ["RS256"],
        requiredClaims: ["exp", "iat", "email"],
      }),
    ).pipe(
      Effect.map(({ payload }) => {
        const email = String(payload.email).toLowerCase()
        return moderators.find((each) => each.email === email)?.name ?? null
      }),
      // It names no person, only what was wrong, for example that Cloudflare gave us no keys.
      Effect.catch(({ cause }) =>
        Effect.logWarning(
          `A moderator was kept out: ${cause instanceof Error ? cause.name : "unknown"}`,
        ).pipe(Effect.as(null)),
      ),
    )
  }
}

export const moderatorsLayer = (moderatorOf: ModeratorOf) =>
  Layer.succeed(
    ModeratorAuthentication,
    ModeratorAuthentication.of((effect, { headers }) =>
      Effect.gen(function* () {
        const name = yield* moderatorOf(headers)
        if (name === null) return yield* new Unauthorized()
        return yield* Effect.provideService(effect, CurrentModerator, { name })
      }),
    ),
  )
