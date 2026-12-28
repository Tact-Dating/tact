import { Unauthorized } from "@tact/api"
import { CurrentModerator, ModeratorAuthentication } from "@tact/api/moderation"
import { Effect, Layer } from "effect"
import type { Headers } from "effect/http"
import { createRemoteJWKSet, jwtVerify } from "jose"

/** Says who is calling, as it ends up in the log. Null keeps them out. */
export type ModeratorOf = (headers: Headers.Headers) => Effect.Effect<string | null>

/** Cloudflare Access puts its proof of who signed in here. */
export const ACCESS_HEADER = "cf-access-jwt-assertion"

/** Takes "tact" as well as the whole address "https://tact.cloudflareaccess.com". */
const addressOfTeam = (team: string) => {
  const name = team.replace(/^https:\/\//, "").replace(/\.cloudflareaccess\.com\/?$/, "")
  return /^[a-z0-9-]+$/i.test(name) ? `https://${name.toLowerCase()}.cloudflareaccess.com` : null
}

/**
 * Lets in whoever signed in through Cloudflare Access, whose rule for the page is the only list of
 * moderators. We check its proof ourselves, so the page stays closed when Access is missing.
 * Make it once for each server: it remembers Cloudflare's public keys.
 */
export const throughAccess = (settings: {
  /** The team in Cloudflare's Zero Trust. */
  readonly team: string
  /** The page's audience tag there. */
  readonly audience: string
}): ModeratorOf => {
  const issuer = addressOfTeam(settings.team)
  const { audience } = settings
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
        // Programs can get a proof too, but without an address.
        const email = typeof payload.email === "string" ? payload.email.toLowerCase() : ""
        return email.includes("@") ? email : null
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
