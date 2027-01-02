import { Duration, Effect, Schema, Struct } from "effect"
import { Badge, MAX_BADGES } from "./badges.ts"
import { Blur, blurQuery } from "./blur.ts"
import { ChatDate, DateId, DateOutcome, DatePlan, DateRefusal, DateSpot } from "./dates.ts"
import { ChatId, UserId } from "./ids.ts"
import { knownOr } from "./known.ts"
import { Photo, PhotoRefusal } from "./photo.ts"
import { ProfileDetails } from "./profile.ts"

/** Made by the phone, so a message sent twice after a lost connection is stored once. */
export const MessageId = Schema.String.check(Schema.isUUID()).pipe(Schema.brand("MessageId"))
export type MessageId = typeof MessageId.Type

export const MAX_MESSAGE_LENGTH = 500

/** How many messages one person can send in one chat. The server counts them. */
export const MESSAGE_LIMITS = [
  { messages: 20, within: Duration.minutes(1) },
  { messages: 1000, within: Duration.days(1) },
] as const

/** The same, counted over all of a person's chats together. */
export const ALL_CHATS_LIMITS = [
  { messages: 40, within: Duration.minutes(1) },
  { messages: 2000, within: Duration.days(1) },
] as const

/**
 * Everything a phone can ask of one chat in a minute: connecting, sending,
 * sending again and keeping. Nobody gets here by hand.
 */
export const REQUESTS_A_MINUTE = 120

/** So many messages come with the opened chat, and with each step back from there. */
export const MESSAGES_AT_ONCE = 50

export const MessageText = Schema.String.check(
  Schema.isPattern(/\S/),
  Schema.isMaxLength(MAX_MESSAGE_LENGTH),
)

export const Person = Schema.Struct({ id: UserId, name: Schema.String })
export type Person = typeof Person.Type

/** A photo in a chat. It is deleted together with the chat. */
export const ChatPhoto = Schema.Struct({
  /** "refused" after a moderator looked, and then the picture is deleted. What the check
   * refuses never gets into the chat. */
  state: knownOr(Schema.Literals(["checking", "shown", "blurred", "refused"]), "checking"),
  width: Schema.Int,
  height: Schema.Int,
  /** Where to load it from. It works for as long as the photo is there. */
  path: Schema.String,
  blur: Schema.NullOr(Blur).pipe(Schema.withDecodingDefaultKey(Effect.succeed(null))),
})
export type ChatPhoto = typeof ChatPhoto.Type

/** How many photos one person can send in one chat within a day. */
export const CHAT_PHOTOS_A_DAY = 30

/** The message that a photo becomes gets the same id. */
export const chatPhotoPath = (chat: ChatId, id: string) => `/chats/${chat}/photos/${id}`
export const chatPhotoUploadPath = (chat: ChatId, id: string, upload: ChatUpload) =>
  `${chatPhotoPath(chat, id)}?${uploadQuery(upload)}`

/** In the address of an upload: a moderator should look, because the check refused it. */
export const ASKS_PERSON = "askPerson"

export interface ChatUpload {
  readonly blur: string | null
  readonly asksPerson: boolean
}
const uploadQuery = ({ blur, asksPerson }: ChatUpload) =>
  [...blurQuery(blur), ...(asksPerson ? [`${ASKS_PERSON}=yes`] : [])].join("&")

export const ChatPhotoRefusal = Schema.Literals([
  ...PhotoRefusal.literals.filter((reason) => reason !== "noRoom"),
  /** It shows sex or nudity. */
  "refused",
  /** Over a limit for messages, or one of the two can't chat right now. */
  "notNow",
  /** The chat is over. */
  "gone",
])
export type ChatPhotoRefusal = typeof ChatPhotoRefusal.Type
/** The answer to an upload that didn't become a message. */
export const ChatPhotoRefused = Schema.Struct({
  reason: ChatPhotoRefusal,
  /** A person has refused the same photo from them before, so nobody looks at it again. */
  final: Schema.optionalKey(Schema.Boolean),
})

/** A voice message or a round video. It is deleted together with the chat. */
export const ClipKind = Schema.Literals(["voice", "circle"])
export type ClipKind = typeof ClipKind.Type

/** In seconds. Shorter ones are slips of a finger. */
export const CLIP_SECONDS = { voice: { min: 1, max: 300 }, circle: { min: 1, max: 60 } } as const

/** Phones make them smaller than this. */
export const MAX_CLIP_BYTES = { voice: 6_000_000, circle: 14_000_000 } as const

/** How many of them one person can send in one chat within a day. */
export const CLIPS_A_DAY = { voice: 100, circle: 20 } as const

/** Five minutes of someone who talks fast. */
export const MAX_CLIP_WORDS = 8000

/** How loud a voice message is from its start to its end, each from 0 to 9. */
export const LoudnessBars = Schema.String.check(Schema.isPattern(/^\d{0,40}$/))

export const ChatClip = Schema.Struct({
  kind: ClipKind,
  state: ChatPhoto.fields.state,
  seconds: Schema.Int,
  /** Empty for a round video. */
  bars: LoudnessBars,
  /** What was said in a voice message, written down by the phone that sent it. Null when it
   * can't do that, and for a round video. */
  words: Schema.NullOr(Schema.String),
  /** Like the one of a photo. */
  path: Schema.String,
  /** Of the first picture of a round video. */
  blur: Schema.NullOr(Blur).pipe(Schema.withDecodingDefaultKey(Effect.succeed(null))),
})
export type ChatClip = typeof ChatClip.Type

/** The message that it becomes gets the same id. Refusals are the same as for photos. */
export const chatClipPath = (chat: ChatId, id: string) => `/chats/${chat}/clips/${id}`
export const chatClipUploadPath = (
  chat: ChatId,
  id: string,
  clip: ChatUpload & { readonly kind: ClipKind; readonly bars: string },
) => `${chatClipPath(chat, id)}?kind=${clip.kind}&bars=${clip.bars}&${uploadQuery(clip)}`

export const Message = Schema.Struct({
  id: MessageId,
  /** Position in the chat. The phone sorts by it and drops repeats. */
  seq: Schema.Int,
  from: UserId,
  /** Empty for a photo or a clip. */
  text: Schema.String,
  photo: Schema.NullOr(ChatPhoto).pipe(Schema.withDecodingDefaultKey(Effect.succeed(null))),
  clip: Schema.NullOr(ChatClip).pipe(Schema.withDecodingDefaultKey(Effect.succeed(null))),
  sentAt: Schema.Int,
})
export type Message = typeof Message.Type

/** Times are milliseconds since 1970. `endsAt` is null once both people keep the chat. */
export const ChatStatus = Schema.Struct({
  endsAt: Schema.NullOr(Schema.Int),
  keptBy: Schema.Array(UserId),
  /** One of the two can't chat right now. Nobody can write, and time goes on. */
  paused: Schema.Boolean,
  /** While it is paused, they can still say yes to a date, confirm it, cancel it and arrive. */
  datesGoOn: Schema.Boolean.pipe(Schema.withDecodingDefaultKey(Effect.succeed(false))),
  /** After a note with a diamond only this person can write, until they have answered. */
  waitsFor: Schema.NullOr(UserId).pipe(Schema.withDecodingDefaultKey(Effect.succeed(null))),
  date: Schema.NullOr(ChatDate).pipe(Schema.withDecodingDefaultKey(Effect.succeed(null))),
  /**
   * Who of the two can't plan new dates, and until when. It can be over by now. Meanwhile nobody can
   * ask for one or say yes here.
   */
  noDates: Schema.Array(Schema.Struct({ by: UserId, until: Schema.Int })).pipe(
    Schema.withDecodingDefaultKey(Effect.succeed([])),
  ),
})
export type ChatStatus = typeof ChatStatus.Type

/**
 * How far the other person got with the messages of whoever hears this. Each is the `seq` of
 * their newest message that is there, or 0.
 */
export const Receipts = Schema.Struct({
  /** Their phone knows about it. */
  arrived: Schema.Int,
  /** It was on their screen. */
  read: Schema.Int,
})
export type Receipts = typeof Receipts.Type

export const NO_RECEIPTS: Receipts = { arrived: 0, read: 0 }

export const ChatSummary = Schema.Struct({
  id: ChatId,
  peer: Person,
  /** The other person's main photo, once there is a match. */
  photo: Schema.NullOr(Photo).pipe(Schema.withDecodingDefaultKey(Effect.succeed(null))),
  /** What they say on their profile, to have something to start with. Null when they are away. */
  about: Schema.NullOr(ProfileDetails.mapFields(Struct.pick(["line", "tastes", "hereFor"]))).pipe(
    Schema.withDecodingDefaultKey(Effect.succeed(null)),
  ),
  endsAt: Schema.NullOr(Schema.Int),
})
export type ChatSummary = typeof ChatSummary.Type

/**
 * The one line that someone leaves behind when they end a chat. Only its name is
 * sent, so that the other person reads it in their own language.
 */
export const GoodbyeLine = Schema.Literals(["noMatch", "metSomeone", "badTime"])
export type GoodbyeLine = typeof GoodbyeLine.Type

/** With what cancels an agreed date. It matters only shortly before the date. */
const aboutCancelling = {
  /** They don't feel safe. Then it never counts, and the other person isn't told. */
  notSafe: Schema.optionalKey(Schema.Boolean),
  /** The app has said that they can't plan new dates for a while after this one. */
  warned: Schema.optionalKey(Schema.Boolean),
}

/** What the phone sends over a chat's WebSocket. */
export const ChatCommand = Schema.Union([
  Schema.TaggedStruct("Send", { id: MessageId, text: MessageText }),
  /** What was said in the own voice message, once the phone has written it down. */
  Schema.TaggedStruct("Words", {
    id: MessageId,
    words: Schema.String.check(Schema.isPattern(/\S/), Schema.isMaxLength(MAX_CLIP_WORDS)),
  }),
  /** Of an own photo or round video that was sent without one. */
  Schema.TaggedStruct("Blur", { id: MessageId, blur: Blur }),
  Schema.TaggedStruct("Keep", { keep: Schema.Boolean }),
  /** Everything up to this message was on the screen. 0 for a chat without messages. */
  Schema.TaggedStruct("Read", { seq: Schema.Int }),
  /** Asks for the messages before this one. Only this phone gets the answer. */
  Schema.TaggedStruct("Older", { before: Schema.Int }),
  /** Deletes the chat for both people. The other one still gets to see the line. */
  Schema.TaggedStruct("Goodbye", { line: GoodbyeLine, ...aboutCancelling }),
  /** The other person's goodbye was on the screen, so nothing is left to keep. */
  Schema.TaggedStruct("GoodbyeSeen", {}),
  /** Asks the other person out, or changes what this person asked before. */
  Schema.TaggedStruct("AskForDate", {
    id: DateId,
    ...DatePlan.fields,
    spot: DateSpot,
    /** The question of the other person that this answers with something else. */
    insteadOf: Schema.NullOr(DateId).pipe(Schema.withDecodingDefaultKey(Effect.succeed(null))),
  }),
  Schema.TaggedStruct("AnswerDate", {
    id: DateId,
    yes: Schema.Boolean,
    /** Which of the times they picked. Null from apps that know only one. */
    startsAt: Schema.NullOr(Schema.Int).pipe(Schema.withDecodingDefaultKey(Effect.succeed(null))),
  }),
  /** Takes back a question, or cancels what both agreed on. */
  Schema.TaggedStruct("CancelDate", { id: DateId, ...aboutCancelling }),
  /** "I'll be there", on the day. */
  Schema.TaggedStruct("ConfirmDate", { id: DateId }),
  /**
   * The phone has seen that it is at the place of the date. Only that is sent, never where it
   * is, and nothing at all when it is somewhere else.
   */
  Schema.TaggedStruct("ImHere", { id: DateId }),
  /** After waiting. The phone has looked again, like for "ImHere". */
  Schema.TaggedStruct("TheyDidNotCome", { id: DateId }),
  Schema.TaggedStruct("SayHowItWent", { id: DateId, outcome: DateOutcome }),
  /** Once, after a date that they liked. The other person is never told. */
  Schema.TaggedStruct("PickBadges", {
    id: DateId,
    badges: Schema.Array(Badge).check(
      Schema.isMaxLength(MAX_BADGES),
      Schema.makeFilter(
        (all: ReadonlyArray<Badge>) => new Set(all).size === all.length || "Repeated",
      ),
    ),
  }),
])
export type ChatCommand = typeof ChatCommand.Type

/** What the server sends over a chat's WebSocket. */
export const ChatEvent = Schema.Union([
  Schema.TaggedStruct("Opened", {
    me: UserId,
    peer: Person,
    status: ChatStatus,
    /** The newest ones. */
    messages: Schema.Array(Message),
    hasOlder: Schema.Boolean.pipe(Schema.withDecodingDefaultKey(Effect.succeed(false))),
    /** How the last date went for this person. */
    outcome: Schema.NullOr(DateOutcome).pipe(Schema.withDecodingDefaultKey(Effect.succeed(null))),
    receipts: Receipts.pipe(Schema.withDecodingDefaultKey(Effect.succeed(NO_RECEIPTS))),
  }),
  Schema.TaggedStruct("MessageAdded", { message: Message }),
  /** Only whoever wrote the messages hears this. */
  Schema.TaggedStruct("ReceiptsChanged", { receipts: Receipts }),
  /** The answer to "Older": the ones right before that message. */
  Schema.TaggedStruct("OlderMessages", {
    before: Schema.Int,
    messages: Schema.Array(Message),
    hasOlder: Schema.Boolean,
  }),
  /**
   * Over a limit, so this message was not stored. Only its sender hears this.
   * `retryAfter` is in milliseconds from now, because a phone's clock can be wrong.
   */
  Schema.TaggedStruct("SendRefused", { id: MessageId, retryAfter: Schema.Int }),
  Schema.TaggedStruct("StatusChanged", { status: ChatStatus }),
  /** Only whoever asked hears this. */
  Schema.TaggedStruct("DateRefused", { id: DateId, reason: DateRefusal }),
  /** Only whoever said it hears this. */
  Schema.TaggedStruct("OutcomeSaved", { id: DateId, outcome: DateOutcome }),
  /** Instead of "Opened", or while the chat is open. There are no messages any more. */
  Schema.TaggedStruct("SaidGoodbye", {
    peer: Person,
    line: GoodbyeLine,
    /** The date that the other one left like this, while this person was there. */
    date: Schema.NullOr(ChatDate).pipe(Schema.withDecodingDefaultKey(Effect.succeed(null))),
  }),
  Schema.TaggedStruct("Ended", {}),
])
export type ChatEvent = typeof ChatEvent.Type

export const ChatCommandJson = Schema.fromJsonString(ChatCommand)
export const ChatEventJson = Schema.fromJsonString(ChatEvent)

/** Close codes from the range that WebSocket leaves to applications. */
export const ChatClose = {
  /** The chat is over. Do not reconnect. */
  ended: 4000,
  /** The phone sent something the server can't read. */
  badCommand: 4001,
  /** Too many requests in a minute. Reconnect later, not at once. */
  tooFast: 4002,
  /** This person signed out their other phones. The one that is still signed in connects again. */
  signedOutElsewhere: 4003,
} as const
