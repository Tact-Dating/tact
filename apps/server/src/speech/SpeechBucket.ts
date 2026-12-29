import * as Cloudflare from "@alchemy.run/cloudflare"
import { REGION } from "../region.ts"

/** What phones need to write down speech. Anyone may have it, and it can be loaded again. */
export const SpeechBucket = Cloudflare.R2.Bucket("speech", { jurisdiction: REGION })
