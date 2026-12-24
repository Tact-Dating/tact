import * as Cloudflare from "@alchemy.run/cloudflare"
import * as RemovalPolicy from "alchemy/RemovalPolicy"
import { Stage } from "alchemy/Stage"
import { Effect } from "effect"

/** Kept in the EU. That can't be changed later without making a new database. */
export const Database = Cloudflare.D1.Database("db", {
  migrations: new URL("../migrations", import.meta.url).pathname,
  jurisdiction: "eu",
}).pipe(RemovalPolicy.protect(Effect.map(Stage, (stage) => stage === "prod")))
