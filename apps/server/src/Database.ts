import * as Cloudflare from "@alchemy.run/cloudflare"
import { protectInProduction } from "./production.ts"
import { REGION } from "./region.ts"

/** Kept in the region. That can't be changed later without making a new database. */
export const Database = Cloudflare.D1.Database("database", {
  migrations: new URL("../migrations", import.meta.url).pathname,
  jurisdiction: REGION,
}).pipe(protectInProduction)
