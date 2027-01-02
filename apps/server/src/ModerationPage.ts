import { fileURLToPath } from "node:url"
import * as Cloudflare from "@alchemy.run/cloudflare"
import type { Worker } from "@alchemy.run/cloudflare/Workers"

const page = new URL("../../moderation/", import.meta.url)

/** What `vite build` made of the page. */
const BUILT = fileURLToPath(new URL("dist", page))

/**
 * No other site can show the page or get anything from it, and search engines leave it out.
 * Styles in elements are needed by React.
 */
const HEADERS = `/*
  Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; media-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'
  Referrer-Policy: no-referrer
  X-Content-Type-Options: nosniff
  X-Robots-Tag: noindex
`

/**
 * The moderators' page. It has a Worker of its own, so that Cloudflare Access can stand in
 * front of all of it without touching the app's server.
 */
export const moderationPage = (api: Worker, directory = BUILT) =>
  Cloudflare.Worker("moderation", {
    main: fileURLToPath(new URL("src/worker.ts", page)),
    assets: { directory, headers: HEADERS },
    env: { API: api },
  })
