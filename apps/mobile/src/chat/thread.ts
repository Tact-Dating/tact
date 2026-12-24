import type { ChatEvent, ChatStatus, Message, MessageId, Person, UserId } from "@tact/api"

export interface PendingMessage {
  readonly id: MessageId
  readonly text: string
}

/** What one phone knows about a chat. */
export interface Thread {
  readonly phase: "connecting" | "open" | "ended"
  readonly me: UserId | null
  readonly peer: Person | null
  readonly status: ChatStatus | null
  readonly messages: ReadonlyArray<Message>
  /** Written here, not confirmed by the server yet. Sent again after a reconnect. */
  readonly pending: ReadonlyArray<PendingMessage>
  /** Set while the server takes no more messages from this person. */
  readonly limitedUntil: number | null
}

export const emptyThread: Thread = {
  phase: "connecting",
  me: null,
  peer: null,
  status: null,
  messages: [],
  pending: [],
  limitedUntil: null,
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
    case "Opened":
      return withMessages(
        {
          ...thread,
          phase: "open",
          me: event.me,
          peer: event.peer,
          status: event.status,
          limitedUntil: null,
        },
        event.messages,
      )
    case "MessageAdded":
      return withMessages(thread, [event.message])
    // The message stays pending, and goes out again when the wait is over.
    case "SendRefused":
      return { ...thread, limitedUntil: thread.limitedUntil ?? now + event.retryAfter }
    case "StatusChanged":
      return { ...thread, status: event.status }
    // The chat is deleted for both people, so the phone forgets it too.
    case "Ended":
      return { ...emptyThread, phase: "ended", peer: thread.peer }
  }
}

export const write = (thread: Thread, message: PendingMessage): Thread =>
  thread.phase === "ended" ? thread : { ...thread, pending: [...thread.pending, message] }

export const limitOver = (thread: Thread): Thread => ({ ...thread, limitedUntil: null })

export const disconnected = (thread: Thread): Thread =>
  thread.phase === "ended" ? thread : { ...thread, phase: "connecting" }

export type Keeping = "nobody" | "me" | "them" | "both"

export const keeping = ({ status, me }: Pick<Thread, "status" | "me">): Keeping => {
  if (status === null) return "nobody"
  if (status.endsAt === null) return "both"
  if (status.keptBy.length === 0) return "nobody"
  return status.keptBy.some((id) => id === me) ? "me" : "them"
}
