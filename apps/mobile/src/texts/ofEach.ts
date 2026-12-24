import type { Taste } from "@tact/api"

/** Puts each taste into the same sentence. In English every one needs its own. */
export const ofEach = (tastes: Record<Taste, string>, sentence: (taste: string) => string) =>
  Object.fromEntries(
    Object.entries(tastes).map(([taste, words]) => [taste, sentence(words)]),
  ) as Record<Taste, string>

/** For the middle of a sentence. Not for German, where nouns stay large. */
export const inside = (words: string) => words.charAt(0).toLowerCase() + words.slice(1)
