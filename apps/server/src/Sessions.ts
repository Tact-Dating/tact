import { Authentication, CurrentUser, type Person, Unauthorized } from "@tact/api"
import { Context, Effect, Layer } from "effect"
import type { Headers } from "effect/http"

/** Turns the token a phone sends into the person it belongs to. */
export class Sessions extends Context.Service<
  Sessions,
  { readonly verify: (token: string) => Effect.Effect<Person, Unauthorized> }
>()("@tact/server/Sessions") {
  /** Sign-in is not built yet, so a deployed server lets nobody in. */
  static readonly closed = Layer.succeed(Sessions, {
    verify: () => Effect.fail(new Unauthorized()),
  })
}

const bearer = (headers: Headers.Headers) => {
  const header = headers.authorization
  return header?.startsWith("Bearer ") ? header.slice("Bearer ".length) : ""
}

export const AuthenticationLive = Layer.effect(
  Authentication,
  Effect.map(Sessions, (sessions) =>
    Authentication.of((effect, { headers }) =>
      sessions
        .verify(bearer(headers))
        .pipe(Effect.flatMap((person) => Effect.provideService(effect, CurrentUser, person))),
    ),
  ),
)
