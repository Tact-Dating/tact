/**
 * The country decides which rules, texts and checks apply to someone. It is not
 * the region, which says where their data lives.
 *
 * Tact is offered only in Poland, so every account gets this one. With a second
 * country, sign-up has to find out which one it is.
 */
export const COUNTRY = "PL"

export const TIME_ZONE = "Europe/Warsaw"

/** The day it is in that country, like "2026-12-24". */
export const dayInCountry = (now: number) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now)
