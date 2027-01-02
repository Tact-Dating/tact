import { SignedIn } from "@tact/api"
import { Option, Schema } from "effect"
import { Atom } from "effect/reactivity"
import { reports } from "./errors/notice.ts"
import { storage } from "./storage.ts"

export type Session = typeof SignedIn.Type

const KEY = "tact-session"
const SessionJson = Schema.fromJsonString(SignedIn)
const decode = Schema.decodeUnknownOption(SessionJson)
const encode = Schema.encodeSync(SessionJson)

const current = Atom.make<Session | null>(Option.getOrNull(decode(storage.read(KEY)))).pipe(
  Atom.keepAlive,
)

/** Who is signed in. The phone remembers it until they sign out. */
export const sessionAtom = Atom.writable(
  (get) => get(current),
  (ctx, session: Session | null) => {
    if (session === null) {
      storage.remove(KEY)
      // Whoever uses this phone next is asked again.
      reports.answer(null)
    } else storage.write(KEY, encode(session))
    ctx.set(current, session)
  },
)

/** Changes only when someone signs in or out, not with every step of sign-up. */
export const tokenAtom = Atom.map(sessionAtom, (session) => session?.token ?? "")

/**
 * Counts up when the server says something that doesn't fit the session, such as that the
 * account is closed. The app then asks it again who is signed in.
 */
export const askWhoIAmAtom = Atom.keepAlive(Atom.make(0))
