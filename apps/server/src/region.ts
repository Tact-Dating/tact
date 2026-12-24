/**
 * The one setting for where this copy of Tact runs. It is part of every resource
 * name, and it is where Cloudflare must keep the database and the chats.
 *
 * Don't change it once something is deployed: that makes new, empty resources.
 */
export const REGION = "eu"

/**
 * Alchemy starts every resource name with the stack's name, so this gives them
 * all the "tact-eu-" prefix. Don't pass `name` to a resource: that replaces the
 * generated name, prefix included.
 */
export const STACK_NAME = `tact-${REGION}`
