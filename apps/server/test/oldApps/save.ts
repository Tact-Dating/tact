import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { APP_LEVEL } from "@tact/api"
import { callsNow } from "./calls.ts"

// Keeps what the app of a store release says and reads, so that later servers are tested with it.
const file = new URL(`level-${APP_LEVEL}.json`, import.meta.url)
const calls = `${JSON.stringify(callsNow())}\n`
if (existsSync(file) && readFileSync(file, "utf8") !== calls) {
  console.error(
    `Another release has level ${APP_LEVEL}. Raise APP_LEVEL in packages/api/src/level.ts.`,
  )
  process.exit(1)
}
writeFileSync(file, calls)
console.log(`Saved level ${APP_LEVEL}. Commit it.`)
