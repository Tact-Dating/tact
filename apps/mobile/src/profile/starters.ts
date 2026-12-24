import { storage } from "../storage.ts"
import type { Texts } from "../texts/languages.ts"

/**
 * A beginning of a sentence that helps to write the line on a profile. Others see only what
 * was written after it, so the server never hears which one it was.
 */
export type Starter = keyof Texts["line"]["starters"]

export const STARTERS = ["sundays", "proud", "learning"] as const satisfies ReadonlyArray<Starter>

const KEY = "tact-line-starter"

/** The one that was picked last on this phone. */
export const starterBefore = (): Starter => {
  const before = storage.read(KEY)
  return STARTERS.find((each) => each === before) ?? "sundays"
}

export const rememberStarter = (starter: Starter) => storage.write(KEY, starter)
