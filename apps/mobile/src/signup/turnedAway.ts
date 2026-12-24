import { storage } from "../storage.ts"

const KEY = "tact-turned-away"

/**
 * Without this, someone under 18 could go back and pick another year at once.
 * It ends after a day, because adults mistype their year too. Only the time is
 * kept, never the date they entered.
 */
const LASTS = 24 * 60 * 60 * 1000

/** Whoever tests the app must not lock their own phone. Reinstalling doesn't help on an iPhone. */
const FORGETS = __DEV__ || process.env.EXPO_PUBLIC_TEST_TOOLS === "yes"

export const turnAway = () => {
  if (!FORGETS) storage.write(KEY, String(Date.now()))
}

export const isTurnedAway = () => {
  if (FORGETS) return false
  const since = Number(storage.read(KEY) ?? Number.NaN)
  return Date.now() - since < LASTS
}
