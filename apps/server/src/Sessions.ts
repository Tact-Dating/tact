import {
  type Account,
  AccountAuthentication,
  Authentication,
  CheckedAuthentication,
  CurrentAccount,
  CurrentUser,
} from "@tact/api"
import { Effect, Layer } from "effect"
import type { Headers } from "effect/http"
import { Accounts, checkedPersonOf, personOf } from "./accounts/Accounts.ts"

/** The token a phone sent with a call, or "" without one. */
export const bearerToken = (headers: Headers.Headers) => {
  const header = headers.authorization
  return header?.startsWith("Bearer ") ? header.slice("Bearer ".length) : ""
}

/** For calls about the own account, which may still be in the middle of sign-up. */
const AccountAuthenticationLive = Layer.effect(
  AccountAuthentication,
  Effect.map(Accounts, (accounts) =>
    AccountAuthentication.of((effect, { headers }) =>
      accounts
        .verify(bearerToken(headers))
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
  Effect.map(Accounts, (accounts) =>
    Authentication.of((effect, { headers }) =>
      accounts.verify(bearerToken(headers)).pipe(
        Effect.flatMap(personOf),
        Effect.flatMap((person) => Effect.provideService(effect, CurrentUser, person)),
      ),
    ),
  ),
)

/** The same, with a passed face check. */
const CheckedAuthenticationLive = Layer.effect(
  CheckedAuthentication,
  Effect.map(Accounts, (accounts) =>
    CheckedAuthentication.of((effect, { headers }) =>
      accounts.verify(bearerToken(headers)).pipe(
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
)
