import type { Person } from "@tact/api"
import { Atom } from "effect/reactivity"

export interface Session {
  readonly me: Person
  readonly token: string
}

/** Who is signed in. It is lost when the app closes until real sign-in stores it. */
export const sessionAtom = Atom.make<Session | null>(null).pipe(Atom.keepAlive)
