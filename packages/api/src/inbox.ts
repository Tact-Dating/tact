import { Schema } from "effect"
import { ChatId } from "./ids.ts"

/** What one person needs to know about one of their chats without opening it. */
export const ChatNews = Schema.Struct({
  id: ChatId,
  /** Messages from the other person that this person has not seen. */
  unread: Schema.Int,
  /** They have never opened this chat. */
  isNew: Schema.Boolean,
  /** The other person wrote last, and an answer is possible. */
  yourTurn: Schema.Boolean,
  /** The other person left. Opening the chat shows their last line. */
  saidGoodbye: Schema.Boolean,
  /** When something last happened, for the order of the list. */
  changedAt: Schema.Int,
  endsAt: Schema.NullOr(Schema.Int),
})
export type ChatNews = typeof ChatNews.Type

/** What the server sends to the app for as long as it is open. */
export const InboxEvent = Schema.Union([
  /** Everything, right after connecting. */
  Schema.TaggedStruct("Inbox", { chats: Schema.Array(ChatNews) }),
  Schema.TaggedStruct("ChatChanged", { chat: ChatNews }),
  Schema.TaggedStruct("ChatGone", { id: ChatId }),
])
export type InboxEvent = typeof InboxEvent.Type

export const InboxEventJson = Schema.fromJsonString(InboxEvent)

/** The WebSocket for all chats together. It takes the same subprotocol as a chat's. */
export const INBOX_PATH = "/inbox/live"

/** The app asks now and then whether the connection is alive. Nothing else is sent to it. */
export const INBOX_PING = "ping"
export const INBOX_PONG = "pong"
