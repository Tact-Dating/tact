/** The name of the landing page in Cloudflare, which is also the start of its address. */
export const SITE_WORKER_NAME = "tact-eu-site"

/**
 * Where the landing page is. Invitations lead there, so when Tact gets an address of its own,
 * the old one has to go on working for the links that people have sent already.
 */
export const SITE_ADDRESS = `https://${SITE_WORKER_NAME}.bv-shulha.workers.dev`

/**
 * With a code after it, this opens the app wherever it is installed. The landing page has it on
 * a button, for phones that show the page although they have the app.
 */
export const APP_INVITATION = "tact://i/"
