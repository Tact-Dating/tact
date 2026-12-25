/** Compares words without accents and apostrophes, which people often leave out on a phone. */
export const plain = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\p{M}'’ʼ`]/gu, "")
    .replaceAll("ł", "l")

export const wordsOf = (text: string): ReadonlyArray<string> =>
  plain(text)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)

/** Whether a word is one of these. An asterisk stands for any ending. */
export const oneOf = (list: string): ((word: string) => boolean) => {
  const all = list.split(/\s+/).filter(Boolean).map(plain)
  const whole = new Set(all.filter((word) => !word.endsWith("*")))
  const starts = all
    .filter((word) => word.endsWith("*"))
    .map((word) => word.slice(0, -1))
    // An asterisk alone would be every word.
    .filter((start) => start.length > 1)
  return (word) => whole.has(word) || starts.some((start) => word.startsWith(start))
}
