import { Atom } from "effect/reactivity"
import { storage } from "../storage.ts"

const KEY = "tact-here-by-itself"

/** Whether the phone says "I'm here" for someone. Null when they were not asked yet. */
export type ByItself = "yes" | "no" | null

const read = (): ByItself => {
  const kept = storage.read(KEY)
  return kept === "yes" || kept === "no" ? kept : null
}

const current = Atom.make<ByItself>(read()).pipe(Atom.keepAlive)

/** Stays on this phone, and is forgotten when the person signs out. */
export const byItselfAtom = Atom.writable(
  (get) => get(current),
  (ctx, answer: ByItself) => {
    if (answer === null) storage.remove(KEY)
    else storage.write(KEY, answer)
    ctx.set(current, answer)
  },
)
