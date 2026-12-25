import { storage } from "../storage.ts"

const KEY = "tact-welcome-pages"

/** The pages that show what Tact is about come once, also for someone who skips them. */
export const hasSeenPages = () => storage.read(KEY) !== null

export const rememberPages = () => storage.write(KEY, "seen")
