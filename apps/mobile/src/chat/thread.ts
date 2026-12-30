import type {
  ChatCommand,
  ChatDate,
  ChatEvent,
  ChatNews,
  ChatPhotoRefusal,
  ChatStatus,
  ClipKind,
  DateId,
  DateOutcome,
  DateRefusal,
  GoodbyeLine,
  Message,
  MessageId,
  Person,
  Receipts,
  Silence,
  UserId,
} from "@tact/api"
import { NO_RECEIPTS } from "@tact/api"

/** A photo that is still on the phone. */
export interface LocalPhoto {
  readonly kind: "photo"
  readonly uri: string
  readonly width: number
  readonly height: number
}

/** A voice message or a round video that is still on the phone. */
export interface LocalClip {
  readonly kind: ClipKind
  readonly uri: string
  readonly seconds: number
  /** Like in the message that it becomes. */
  readonly bars: string
}

/** What has to reach the server although nobody writes it into the chat. */
export type SaidCommand = Extract<
  ChatCommand,
  {
    _tag:
      | "Keep"
      | "AskForDate"
      | "AnswerDate"
      | "CancelDate"
      | "ConfirmDate"
      | "ImHere"
      | "TheyDidNotCome"
      | "SayHowItWent"
      | "PickBadges"
  }
>

export type LocalFile = LocalPhoto | LocalClip

/** With "final", a person has refused the same photo before. */
export type FileTrouble = ChatPhotoRefusal | "final" | "unreachable"

export interface PendingMessage {
  readonly id: MessageId
  readonly text: string
  /** Files go to the server another way, and only a tap sends them again. */
  readonly file: LocalFile | null
  /** Why the file is not there yet, or null while it is on its way. */
  readonly trouble: FileTrouble | null
  /** The check refused the file, and a moderator should look at it instead. */
  readonly asksPerson?: boolean
}

/** What someone decided here, until the server has said something about it. */
export interface Said {
  readonly command: SaidCommand
  /**
   * There was no connection when they said it, so the screen goes on as if the server knew.
   * With one, the answer is there in a moment, and it can be a no.
   */
  readonly late: boolean
  /** Went out over the connection there is now. */
  readonly sent: boolean
}

/** What one phone knows about a chat. */
export interface Thread {
  /** "goodbye" means that the other person left, and only their line is there. */
  readonly phase: "connecting" | "open" | "goodbye" | "ended"
  readonly me: UserId | null
  readonly peer: Person | null
  readonly status: ChatStatus | null
  readonly messages: ReadonlyArray<Message>
  /** Whether the server has messages from before these. "loading" once this phone wants them. */
  readonly older: "none" | "more" | "loading"
  /** These messages are from an earlier time, so the server's newest ones replace them all. */
  readonly fromBefore: boolean
  /** Written here, not confirmed by the server yet. Sent again after a reconnect. */
  readonly pending: ReadonlyArray<PendingMessage>
  /** Sent again after a reconnect, like the messages. In the order they said it. */
  readonly said: ReadonlyArray<Said>
  /** Set while the server takes no more messages from this person. */
  readonly limitedUntil: number | null
  /** The other person's last line. */
  readonly goodbye: GoodbyeLine | null
  /** The date for which this person was waiting when the other one left with that line. */
  readonly left: ChatDate | null
  /** The own last line, sent again until the chat is over. */
  readonly leaving: GoodbyeLine | null
  /** How the last date went for this person. The other one is never told. */
  readonly outcome: DateOutcome | null
  /** How far the other person got with the messages of this one. */
  readonly receipts: Receipts
  /** Why the server didn't take the last date that was asked for here. */
  readonly refused: { readonly id: DateId; readonly reason: DateRefusal } | null
}

export const emptyThread: Thread = {
  phase: "connecting",
  me: null,
  peer: null,
  status: null,
  messages: [],
  older: "none",
  fromBefore: false,
  pending: [],
  said: [],
  limitedUntil: null,
  goodbye: null,
  left: null,
  leaving: null,
  outcome: null,
  receipts: NO_RECEIPTS,
  refused: null,
}

const merge = (known: ReadonlyArray<Message>, arrived: ReadonlyArray<Message>) => {
  const bySeq = new Map([...known, ...arrived].map((message) => [message.seq, message]))
  return [...bySeq.values()].sort((a, b) => a.seq - b.seq)
}

const withMessages = (thread: Thread, arrived: ReadonlyArray<Message>): Thread => {
  const confirmed = new Set<string>(arrived.map((message) => message.id))
  return {
    ...thread,
    messages: merge(thread.messages, arrived),
    pending: thread.pending.filter((message) => !confirmed.has(message.id)),
  }
}

export const receive = (thread: Thread, event: ChatEvent, now: number): Thread => {
  switch (event._tag) {
    case "Opened": {
      const first = event.messages[0]?.seq ?? 0
      // What is here from before those stays, unless too much was written since then to
      // know what is missing in between. What this phone only remembered goes: a moderator
      // can have refused a photo since then.
      const known =
        event.hasOlder && !thread.fromBefore && lastSeq(thread) >= first
          ? thread.messages.filter(({ seq }) => seq < first)
          : []
      return withMessages(
        {
          ...thread,
          messages: known,
          older:
            known.length > 0 || (event.hasOlder && thread.older === "loading")
              ? thread.older
              : event.hasOlder
                ? "more"
                : "none",
          fromBefore: false,
          phase: "open",
          me: event.me,
          peer: event.peer,
          status: event.status,
          outcome: event.outcome,
          receipts: event.receipts,
          limitedUntil: null,
          said: thread.said
            // A chat that both keep has no end, and nobody can take that back.
            .filter(({ command }) => command._tag !== "Keep" || event.status.endsAt !== null)
            .map((each) => ({ ...each, sent: false })),
        },
        event.messages,
      )
    }
    case "MessageAdded": {
      // A moderator decided about an older photo that is not loaded yet. It would leave a hole.
      const isNotLoaded = thread.older !== "none" && event.message.seq < firstSeq(thread)
      return isNotLoaded ? thread : withMessages(thread, [event.message])
    }
    case "ReceiptsChanged":
      return { ...thread, receipts: event.receipts }
    case "OlderMessages":
      if (event.before !== firstSeq(thread)) return thread
      return { ...withMessages(thread, event.messages), older: event.hasOlder ? "more" : "none" }
    // The message stays pending, and goes out again when the wait is over.
    case "SendRefused":
      return { ...thread, limitedUntil: thread.limitedUntil ?? now + event.retryAfter }
    case "StatusChanged":
      return {
        ...thread,
        status: event.status,
        said: answered(thread.said),
        outcome: event.status.date?.id === thread.status?.date?.id ? thread.outcome : null,
      }
    case "DateRefused":
      return {
        ...thread,
        said: thread.said.filter(
          ({ command }) => command._tag !== "AskForDate" || command.id !== event.id,
        ),
        refused: { id: event.id, reason: event.reason },
      }
    case "OutcomeSaved":
      return event.id === thread.status?.date?.id ? { ...thread, outcome: event.outcome } : thread
    case "SaidGoodbye":
      return {
        ...emptyThread,
        phase: "goodbye",
        peer: event.peer,
        goodbye: event.line,
        left: event.date,
        // It can still be on its way when the connection breaks.
        said: thread.said
          .filter(({ command }) => event.date !== null && command._tag === "TheyDidNotCome")
          .map((each) => ({ ...each, sent: false })),
      }
    // The chat is deleted for both people, so the phone forgets it too. Only a
    // goodbye stays on the screen until it is closed.
    case "Ended":
      if (thread.phase === "goodbye") return thread
      return { ...emptyThread, phase: "ended", peer: thread.peer, leaving: thread.leaving }
  }
}

/** The server says how things are after each of them, one after the other. */
const answered = (said: Thread["said"]) => (said[0]?.sent ? said.slice(1) : said)

const isOver = ({ phase }: Thread) => phase === "ended" || phase === "goodbye"

export const write = (thread: Thread, message: PendingMessage): Thread =>
  isOver(thread) ? thread : { ...thread, pending: [...thread.pending, message] }

/** After a goodbye, all that can be said is that they didn't come. */
const canSay = (thread: Thread, { _tag }: SaidCommand) =>
  !isOver(thread) || (thread.left !== null && _tag === "TheyDidNotCome")

export const say = (thread: Thread, command: SaidCommand): Thread =>
  !canSay(thread, command)
    ? thread
    : {
        ...thread,
        said: [...thread.said, { command, late: thread.phase !== "open", sent: false }],
      }

/** All of it is on its way. The server never says anything about badges. */
export const saidSent = (thread: Thread): Thread => ({
  ...thread,
  said: thread.said
    .filter(({ command }) => command._tag !== "PickBadges")
    .map((each) => ({ ...each, sent: true })),
})

/** Notes how sending a file is going. */
export const fileTrouble = (thread: Thread, id: MessageId, trouble: FileTrouble | null) => ({
  ...thread,
  pending: thread.pending.map((message) => (message.id === id ? { ...message, trouble } : message)),
})

export const askPerson = (thread: Thread, id: MessageId): Thread => ({
  ...thread,
  pending: thread.pending.map((message) =>
    message.id === id ? { ...message, asksPerson: true } : message,
  ),
})

/** Gives up on a message that never reached the server. */
export const drop = (thread: Thread, id: MessageId): Thread => ({
  ...thread,
  pending: thread.pending.filter((message) => message.id !== id),
})

/** Files that didn't get through and can be tried again. */
export const lostFiles = ({ pending }: Thread) =>
  pending.filter(({ file, trouble }) => file !== null && trouble === "unreachable")

/** Nobody knows how far the files got that were on their way before. */
export const startAgain = (thread: Thread): Thread => ({
  ...thread,
  said: thread.said.map((each) => ({ ...each, sent: false })),
  pending: thread.pending.map((message) =>
    message.file !== null && message.trouble === null
      ? { ...message, trouble: "unreachable" }
      : message,
  ),
})

/** What goes out over the connection to the chat. */
export const pendingTexts = ({ pending }: Thread) => pending.filter(({ file }) => file === null)

export const limitOver = (thread: Thread): Thread => ({ ...thread, limitedUntil: null })

export const disconnected = (thread: Thread): Thread =>
  isOver(thread) ? thread : { ...thread, phase: "connecting" }

export const leave = (thread: Thread, line: GoodbyeLine): Thread =>
  isOver(thread) ? thread : { ...thread, leaving: line }

/** Own voice messages that the other person can't read yet. */
export const withoutWords = ({ me, messages }: Thread) =>
  messages.filter(({ from, clip }) => from === me && clip?.kind === "voice" && clip.words === null)

/** What someone knows about an own message once the server has it. */
export type Mark = "sent" | "arrived" | "read"

/** Null for a picture that the other person doesn't get to see, or not yet. */
export const markOf = (
  { seq, photo, clip }: Pick<Message, "seq" | "photo" | "clip">,
  { arrived, read }: Receipts,
): Mark | null => {
  const state = (photo ?? clip)?.state
  if (state === "checking" || state === "refused") return null
  return seq <= read ? "read" : seq <= arrived ? "arrived" : "sent"
}

/** The number of the oldest message that is here, or 0. */
export const firstSeq = ({ messages }: Pick<Thread, "messages">) => messages[0]?.seq ?? 0

export const wantOlder = (thread: Thread): Thread =>
  thread.older === "more" ? { ...thread, older: "loading" } : thread

/** The number of the newest message, or 0. */
export const lastSeq = ({ messages }: Thread) => messages.at(-1)?.seq ?? 0

/** From when on the chat asks for an answer or a goodbye, before it disappears. */
export const LAST_CALL = 3 * 3_600_000

/** The other person wrote last, and there is not much time left to answer. */
export const isLastCall = (thread: Thread, now: number) => {
  const { phase, me, status, messages, pending, leaving } = thread
  if (phase !== "open" || status === null || status.endsAt === null || status.paused) return false
  const last = messages.at(-1)
  const theirs = last !== undefined && last.from !== me && pending.length === 0
  return theirs && leaving === null && status.endsAt - now <= LAST_CALL
}

/** The last word is this person's, so they may want to know when an answer comes. */
export const isWaiting = ({ phase, me, messages, pending, leaving }: Thread) =>
  phase === "open" && leaving === null && (pending.length > 0 || messages.at(-1)?.from === me)

/** Why nobody or only the other person can write now. Null when this person can. */
export const silence = ({ status, me }: Pick<Thread, "status" | "me">): Silence | null => {
  if (status === null) return null
  if (status.paused) return "paused"
  return status.waitsFor !== null && status.waitsFor !== me ? "waiting" : null
}

/**
 * The same from the first moment, before the chat itself has said anything. The inbox knows
 * it, or this phone does because it just began the chat. "unknown" when neither does, and
 * when the chat is probably over. Then nobody should start to record something.
 */
export const silenceSoFar = (
  thread: Pick<Thread, "phase" | "status" | "me">,
  news: Pick<ChatNews, "silence" | "saidGoodbye" | "endsAt"> | undefined,
  begun: Silence | null | undefined,
  now: number,
): Silence | "unknown" | null => {
  if (thread.phase === "open") return silence(thread)
  const isOver = news?.saidGoodbye || (news?.endsAt != null && news.endsAt <= now)
  if (isOver) return "unknown"
  // The inbox is connected, so it is newer than what the chat said some time ago.
  if (news?.silence !== undefined) return news.silence
  if (thread.status !== null) return silence(thread)
  return begun === undefined ? "unknown" : begun
}

export type Keeping = "nobody" | "me" | "them" | "both"

export const keeping = ({ status, me }: Pick<Thread, "status" | "me">): Keeping => {
  if (status === null) return "nobody"
  if (status.endsAt === null) return "both"
  if (status.keptBy.length === 0) return "nobody"
  return status.keptBy.some((id) => id === me) ? "me" : "them"
}
