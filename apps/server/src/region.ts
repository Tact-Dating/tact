import { ChatId, DecisionId, ReportId, UserId } from "@tact/api"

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

/**
 * Holds what Alchemy remembers about the deployed resources, encrypted. Alchemy
 * makes it on the first deploy. With another name, it would forget them all.
 */
export const STATE_WORKER_NAME = `${STACK_NAME}-state`

/** Ids say which region holds the data, whatever that person's country is, and what they are for. */
/** The opposite of `accountToken` in @tact/api. */
export const userIdWith = (token: string) => UserId.make(`${REGION}_user_${token}`)
export const newUserId = () => userIdWith(crypto.randomUUID())
export const newChatId = () => ChatId.make(`${REGION}_chat_${crypto.randomUUID()}`)
export const newReportId = () => ReportId.make(`${REGION}_report_${crypto.randomUUID()}`)
export const newDecisionId = () => DecisionId.make(`${REGION}_decision_${crypto.randomUUID()}`)
