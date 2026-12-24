import type { Texts } from "./languages.ts"

/** A date in words, so nobody mixes up 3/4 and 4/3. Phones have no month names of their own. */
export const dayText = (time: number, texts: Texts): string => {
  const date = new Date(time)
  const month = texts.born.months[date.getMonth()] ?? ""
  return texts.time.date(date.getDate(), month, date.getFullYear())
}
