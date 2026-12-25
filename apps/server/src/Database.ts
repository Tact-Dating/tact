import * as Cloudflare from "@alchemy.run/cloudflare"
import * as RemovalPolicy from "alchemy/RemovalPolicy"
import { Stage } from "alchemy/Stage"
import { Effect } from "effect"
import { REGION } from "./region.ts"

/** Kept in the region. That can't be changed later without making a new database. */
export const Database = Cloudflare.D1.Database("database", {
  migrations: new URL("../migrations", import.meta.url).pathname,
  jurisdiction: REGION,
}).pipe(RemovalPolicy.protect(Effect.map(Stage, (stage) => stage === "prod")))
