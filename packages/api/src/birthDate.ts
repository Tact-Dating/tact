import { Schema } from "effect"

export const ADULT_AGE = 18

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/

/** "2000-02-31" looks like a date but isn't one. */
export const isRealDate = (date: string) => {
  if (!DATE.test(date)) return false
  const time = Date.parse(`${date}T00:00:00Z`)
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(date)
}

/** A day without a time zone, like "1998-04-23". */
export const BirthDate = Schema.String.check(
  Schema.makeFilter((date: string) => isRealDate(date) || "Not a date"),
)

/** Whole years on the day `today`. Both are written like "1998-04-23". */
export const ageOn = (today: string, birthDate: string) => {
  const years = Number(today.slice(0, 4)) - Number(birthDate.slice(0, 4))
  return today.slice(5) < birthDate.slice(5) ? years - 1 : years
}
