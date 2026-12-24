import { storage } from "../storage.ts"

const KEY = "tact-turned-away"

/**
 * Without this, someone under 18 could go back and pick another year at once.
 * It ends after a day, because adults mistype their year too. Only the time is
 * kept, never the date they entered.
 */
const LASTS = 24 * 60 * 60 * 1000

export const turnAway = () => storage.write(KEY, String(Date.now()))

export const isTurnedAway = () => {
  const since = Number(storage.read(KEY) ?? Number.NaN)
  return Date.now() - since < LASTS
}
