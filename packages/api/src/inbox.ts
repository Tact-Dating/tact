import { Effect, Schema } from "effect"
import { DateQuestion } from "./dates.ts"
import { ChatId } from "./ids.ts"

/**
 * Why someone can't write in a chat. "paused" is for both people. "waiting" is for
 * whoever sent a note, until the other person has said something.
 */
export const Silence = Schema.Literals(["paused", "waiting"])
export type Silence = typeof Silence.Type

/** What one person needs to know about one of their chats without opening it. */
export const ChatNews = Schema.Struct({
  id: ChatId,
  /** What the other person wrote or did about a date, and this person has not seen. */
  unread: Schema.Int,
  /** The `seq` of the other person's newest message, or 0. The app says that it has arrived. */
  newest: Schema.Int.pipe(Schema.withDecodingDefaultKey(Effect.succeed(0))),
  /** They have never opened this chat. */
  isNew: Schema.Boolean,
  /** The other person wrote last, and an answer is possible. */
  yourTurn: Schema.Boolean,
  /** Null when this person can write. Missing in what was stored before we had it. */
  silence: Schema.optionalKey(Schema.NullOr(Silence)),
  /** The other person left. Opening the chat shows their last line. */
  saidGoodbye: Schema.Boolean,
  /** A date that is ahead, or that wants to know something. */
  date: Schema.NullOr(
    Schema.Struct({ startsAt: Schema.Int, asks: Schema.NullOr(DateQuestion) }),
  ).pipe(Schema.withDecodingDefaultKey(Effect.succeed(null))),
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
  /** Something on the own profile is different, like a photo that a moderator decided about. */
  Schema.TaggedStruct("ProfileChanged", {}),
])
export type InboxEvent = typeof InboxEvent.Type

export const InboxEventJson = Schema.fromJsonString(InboxEvent)

/** The WebSocket for all chats together. It takes the same subprotocol as a chat's. */
export const INBOX_PATH = "/inbox/live"

/** The app asks now and then whether the connection is alive. Nothing else is sent to it. */
export const INBOX_PING = "ping"
export const INBOX_PONG = "pong"
