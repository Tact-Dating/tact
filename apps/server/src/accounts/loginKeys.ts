import type { LoginKind } from "@tact/api"
import { Effect } from "effect"
import type { Scrambler } from "./Scrambler.ts"

export interface KnownLogin {
  readonly kind: LoginKind
  readonly id: string
  readonly emailHash: string | null
}

/** The email of a login counts too. It would open an account at another provider. */
export const emailKey = (emailHash: string) => `email:${emailHash}`

/** A login as something to compare, for logins that rest, are banned, or are of a kept profile. */
export const loginKeys = Effect.fnUntraced(function* (
  { scramble }: Scrambler["Service"],
  { kind, id, emailHash }: KnownLogin,
) {
  const key = yield* scramble("login", `${kind}:${id}`)
  return emailHash === null ? [key] : [key, emailKey(emailHash)]
})
