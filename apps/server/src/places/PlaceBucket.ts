import * as Cloudflare from "@alchemy.run/cloudflare"
import { REGION } from "../region.ts"

/** Names and addresses that are public anyway. Nothing about people. It can be made again. */
export const PlaceBucket = Cloudflare.R2.Bucket("places", { jurisdiction: REGION })
