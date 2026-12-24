import { Schema } from "effect"

/** In the order of the year. Each starts on this day and lasts until the next one. */
const STARTS = [
  ["aquarius", "01-20"],
  ["pisces", "02-19"],
  ["aries", "03-21"],
  ["taurus", "04-20"],
  ["gemini", "05-21"],
  ["cancer", "06-21"],
  ["leo", "07-23"],
  ["virgo", "08-23"],
  ["libra", "09-23"],
  ["scorpio", "10-23"],
  ["sagittarius", "11-22"],
  ["capricorn", "12-22"],
] as const

export const Sign = Schema.Literals(STARTS.map(([sign]) => sign))
export type Sign = typeof Sign.Type

/** The zodiac sign for a date like "1998-04-23". The first days of January are Capricorn. */
export const signOf = (birthDate: string): Sign =>
  STARTS.findLast(([, start]) => start <= birthDate.slice(5))?.[0] ?? "capricorn"
