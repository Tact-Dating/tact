export type Gender = "m" | "f" | "n"

/**
 * Any describing word goes with any thing, so none may say something about a
 * person: no bodies, ages, origins, beliefs or anything that could be read as an
 * insult, also as slang. Each language has its own words, not translated ones.
 */
export interface NameList {
  readonly describing: ReadonlyArray<string>
  /** By grammatical gender, because the describing word has to match it. */
  readonly things: Record<Gender, ReadonlyArray<string>>
  readonly join: (describing: string, gender: Gender, thing: string) => string
}

export const words = (list: string): ReadonlyArray<string> => list.trim().split(/\s+/)
