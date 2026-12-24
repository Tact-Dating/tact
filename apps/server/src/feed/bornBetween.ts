import { FILTER_AGE } from "@tact/api"

/**
 * The birthdays of everyone who has one of these ages on a day. Someone born on
 * `earliest` is already too old. The highest age has no end.
 */
export const bornBetween = (day: string, minAge: number, maxAge: number) => {
  const yearsBefore = (years: number) => `${Number(day.slice(0, 4)) - years}${day.slice(4)}`
  return {
    latest: yearsBefore(minAge),
    earliest: maxAge >= FILTER_AGE.max ? null : yearsBefore(maxAge + 1),
  }
}
