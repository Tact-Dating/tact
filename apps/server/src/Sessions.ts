import {
  type Account,
  AccountAuthentication,
  Authentication,
  CheckedAuthentication,
  CurrentAccount,
  CurrentUser,
} from "@tact/api"
import { Context, Effect, Layer } from "effect"
import type { Headers } from "effect/http"
import { Accounts, checkedPersonOf, personOf } from "./accounts/Accounts.ts"

/** The token a phone sent with a call, or "" without one. */
export const bearerToken = (headers: Headers.Headers) => {
  const header = headers.authorization
  return header?.startsWith("Bearer ") ? header.slice("Bearer ".length) : ""
}

/**
 * Who is calling. The calls of one request come from the same phone, so it is looked up
 * only once. This is built for each request, and must not be shared between them.
 */
class Caller extends Context.Service<
  Caller,
  { readonly verify: (headers: Headers.Headers) => ReturnType<Accounts["Service"]["verify"]> }
>()("@tact/server/Caller") {
  static readonly layer = Layer.effect(
    Caller,
    Effect.gen(function* () {
      const accounts = yield* Accounts
      const known = new Map<string, ReturnType<Accounts["Service"]["verify"]>>()
      return Caller.of({
        verify: Effect.fnUntraced(function* (headers) {
          const token = bearerToken(headers)
          const verified = known.get(token) ?? (yield* Effect.cached(accounts.verify(token)))
          known.set(token, verified)
          return yield* verified
        }),
      })
    }),
  )
}

/** For calls about the own account, which may still be in the middle of sign-up. */
const AccountAuthenticationLive = Layer.effect(
  AccountAuthentication,
  Effect.map(Caller, (caller) =>
    AccountAuthentication.of((effect, { headers }) =>
      caller
        .verify(headers)
        .pipe(
          Effect.flatMap((account: Account) =>
            Effect.provideService(effect, CurrentAccount, account),
          ),
        ),
    ),
  ),
)

/** For everything else. Sign-up has to be finished. */
const PersonAuthenticationLive = Layer.effect(
  Authentication,
  Effect.map(Caller, (caller) =>
    Authentication.of((effect, { headers }) =>
      caller.verify(headers).pipe(
        Effect.flatMap(personOf),
        Effect.flatMap((person) => Effect.provideService(effect, CurrentUser, person)),
      ),
    ),
  ),
)

/** The same, with a passed face check. */
const CheckedAuthenticationLive = Layer.effect(
  CheckedAuthentication,
  Effect.map(Caller, (caller) =>
    CheckedAuthentication.of((effect, { headers }) =>
      caller.verify(headers).pipe(
        Effect.flatMap(checkedPersonOf),
        Effect.flatMap((person) => Effect.provideService(effect, CurrentUser, person)),
      ),
    ),
  ),
)

export const AuthenticationLive = Layer.mergeAll(
  AccountAuthenticationLive,
  PersonAuthenticationLive,
  CheckedAuthenticationLive,
).pipe(Layer.provide(Caller.layer))
