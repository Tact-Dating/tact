import { fileURLToPath } from "node:url"
import * as Cloudflare from "@alchemy.run/cloudflare"
import { SITE_WORKER_NAME } from "@tact/api"

/** What `pnpm --filter @tact/site build` made. Its own file says which headers go along. */
const BUILT = fileURLToPath(new URL("../../site/dist", import.meta.url))

/**
 * The landing page. Unlike other resources it has a fixed name, because the app has its address
 * in it and people read it in invitations. So only one stage can have it.
 */
export const sitePage = (directory = BUILT) =>
  Cloudflare.Worker("site", { name: SITE_WORKER_NAME, assets: { directory } })
