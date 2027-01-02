import {
  ChatCommand,
  ChatId,
  ChatNews,
  ChatStatus,
  ChatSummary,
  ClipKind,
  DateOutcome,
  Message,
  MessageId,
  NO_RECEIPTS,
  Person,
  Receipts,
  UserId,
} from "@tact/api"
import { Option, Schema } from "effect"
import { emptyInbox, type Inbox, isListed } from "../inbox/news.ts"
import { Entry, isWaiting } from "../offline/actions.ts"
import { type Remembered, startOf, unsent } from "./remembered.ts"
import { emptyThread, type LocalFile, type PendingMessage, type Said } from "./thread.ts"

/** A file that still has to be sent. The path is the part that stays when the app is updated. */
const UnsentFile = Schema.Union([
  Schema.Struct({
    kind: Schema.Literal("photo"),
    path: Schema.String,
    width: Schema.Number,
    height: Schema.Number,
  }),
  Schema.Struct({
    kind: ClipKind,
    path: Schema.String,
    seconds: Schema.Number,
    bars: Schema.String,
  }),
])

/** The chats as the phone keeps them while the app is closed. */
export const ChatCopy = Schema.Struct({
  /** Whose chats these are. */
  person: UserId,
  chats: Schema.Array(ChatSummary),
  news: Schema.Array(ChatNews),
  threads: Schema.Array(
    Schema.Struct({
      id: ChatId,
      me: Schema.NullOr(UserId),
      peer: Schema.NullOr(Person),
      status: Schema.NullOr(ChatStatus),
      messages: Schema.Array(Message),
      hasOlder: Schema.Boolean,
      outcome: Schema.NullOr(DateOutcome),
      receipts: Schema.optionalKey(Receipts),
      /** Written, but not with the server yet. Of a file this is only where it is. */
      unsent: Schema.Array(
        Schema.Struct({
          id: MessageId,
          text: Schema.String,
          file: Schema.optionalKey(UnsentFile),
          asksPerson: Schema.optionalKey(Schema.Boolean),
        }),
      ),
      /** The same for what they decided about the chat or a date. */
      said: Schema.optionalKey(Schema.Array(ChatCommand)),
      /** It was over before a message got there. */
      missed: Schema.optionalKey(Schema.Boolean),
    }),
  ),
  /** What else the server doesn't know yet. */
  waiting: Schema.optionalKey(Schema.Array(Entry)),
})
export type ChatCopy = typeof ChatCopy.Type

const CopyJson = Schema.fromJsonString(ChatCopy)
export const encodeCopy = Schema.encodeSync(CopyJson)
const decode = Schema.decodeUnknownOption(CopyJson)

/** Null when it was written by a version of the app that kept something else. */
export const decodeCopy = (text: string) => Option.getOrNull(decode(text))

export interface Chats {
  readonly chats: ReadonlyArray<ChatSummary>
  readonly inbox: Inbox
  readonly remembered: Remembered
  readonly waiting: ReadonlyArray<Entry>
}

export const noChats: Chats = {
  chats: [],
  inbox: emptyInbox,
  remembered: new Map(),
  waiting: [],
}

/** When the last chat ran out of time, or 0. */
export const lastEnd = ({ chats, inbox, remembered }: Chats, now: number) =>
  [...chats, ...inbox.news.values(), ...[...remembered.values()].map(({ status }) => status)]
    .map((each) => each?.endsAt ?? 0)
    .filter((endsAt) => endsAt <= now)
    .reduce((last, endsAt) => Math.max(last, endsAt), 0)

const isSaid = (command: typeof ChatCommand.Type): command is Said["command"] =>
  command._tag === "Keep" || command._tag === "PickBadges" || /Date$|^Say/.test(command._tag)

type PathOf = (uri: string) => string | null

const unsentOf = ({ id, text, file, asksPerson }: PendingMessage, pathOf: PathOf) => {
  if (file === null) return [{ id, text }]
  const { uri, ...about } = file
  const path = pathOf(uri)
  // Browsers can't keep files.
  if (path === null) return []
  return [{ id, text, file: { ...about, path }, ...(asksPerson && { asksPerson }) }]
}

/**
 * Nothing of a chat that is over gets into the copy, only what this person wrote and the
 * server doesn't have. `pathOf` answers with the part of a file's address that stays.
 */
export const copyOf = (
  person: UserId,
  all: Chats,
  now: number,
  pathOf: PathOf = (uri) => uri,
): ChatCopy => {
  const { inbox, remembered } = all
  const isOpen = (id: ChatId, endsAt: number | null) =>
    isListed(inbox, id) && (endsAt === null || endsAt > now)
  const chats = all.chats
    // The inbox hears first when a chat gets more time.
    .map((chat) => ({ ...chat, endsAt: (inbox.news.get(chat.id) ?? chat).endsAt }))
    .filter(({ id, endsAt }) => isOpen(id, endsAt))
  const waits = new Set(unsent(remembered))
  const isOver = (id: ChatId) =>
    !waits.has(id) &&
    all.chats.some((chat) => chat.id === id) &&
    !chats.some((chat) => chat.id === id)
  return {
    person,
    chats,
    news: [...inbox.news.values()].filter(({ id, endsAt }) => isOpen(id, endsAt)),
    threads: [...remembered.keys()].flatMap((id) => {
      const thread = startOf(remembered, id, inbox, now)
      if (thread === emptyThread || isOver(id)) return []
      const { me, peer, status, messages, older, outcome, receipts, pending, said, phase } = thread
      return {
        id,
        me,
        peer,
        status,
        messages,
        hasOlder: older !== "none",
        outcome,
        receipts,
        unsent: pending.flatMap((message) => unsentOf(message, pathOf)),
        said: said.map(({ command }) => command),
        ...(phase === "ended" && { missed: true }),
      }
    }),
    waiting: all.waiting.filter(isWaiting),
  }
}

/** What the app starts with. A chat can have run out of time while the app was closed. */
export const chatsIn = (
  copy: ChatCopy,
  now: number,
  uriOf: (path: string) => string = (path) => path,
): Chats => {
  const inbox = { ...emptyInbox, news: new Map(copy.news.map((news) => [news.id, news])) }
  const kept: Remembered = new Map(
    copy.threads.map(({ id, hasOlder, unsent, said = [], missed = false, ...thread }) => [
      id,
      {
        ...emptyThread,
        ...thread,
        receipts: thread.receipts ?? NO_RECEIPTS,
        phase: missed ? "ended" : "connecting",
        fromBefore: !missed,
        older: hasOlder ? "more" : "none",
        pending: unsent.map(({ file, ...message }) => ({
          ...message,
          file: file === undefined ? null : fileOf(file, uriOf),
          trouble: null,
        })),
        said: said.filter(isSaid).map((command) => ({ command, late: true, sent: false })),
      },
    ]),
  )
  const remembered: Remembered = new Map(
    [...kept.keys()].map((id) => [id, startOf(kept, id, inbox, now)]),
  )
  const all = { chats: copy.chats, inbox, remembered, waiting: copy.waiting ?? [] }
  const { chats, news, threads } = copyOf(copy.person, all, now)
  return {
    ...all,
    chats,
    inbox: { ...emptyInbox, news: new Map(news.map((each) => [each.id, each])) },
    remembered: new Map([...remembered].filter(([id]) => threads.some((t) => t.id === id))),
  }
}

const fileOf = (
  { path, ...about }: typeof UnsentFile.Type,
  uriOf: (path: string) => string,
): LocalFile => ({ ...about, uri: uriOf(path) })
