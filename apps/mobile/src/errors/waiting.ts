import { AppError, MOST_APP_ERRORS } from "@tact/api"
import { Schema } from "effect"

const Waiting = Schema.fromJsonString(Schema.Array(AppError))

/** In milliseconds. Errors rarely come alone. */
export const SEND_AFTER = 5000

/** Whether we may have reports about errors. Null until they were asked. */
export type Allowed = "yes" | "no" | null

interface Phone {
  readonly allowed: () => Allowed
  readonly allow: (allowed: Allowed) => void
  readonly read: () => string | null
  /** At once, because the app may be about to close. Null deletes it. */
  readonly write: (text: string | null) => void
  /** Whether the server has dealt with them. False when it is out of reach. */
  readonly send: (errors: ReadonlyArray<AppError>) => Promise<boolean>
}

/**
 * Keeps errors until the server has them. Before a yes they are only in memory, and nothing is
 * written down or sent. Nothing in here may throw.
 */
export const makeWaiting = ({ allow, read, write, send, ...phone }: Phone) => {
  const attempt = <A>(work: () => A, otherwise: A) => {
    try {
      return work()
    } catch {
      return otherwise
    }
  }
  let allowed = attempt(phone.allowed, null)
  let waiting: ReadonlyArray<AppError> =
    allowed === "yes" ? attempt(() => Schema.decodeSync(Waiting)(read() ?? "[]"), []) : []
  let sending = false
  let timer: ReturnType<typeof setTimeout> | undefined
  /** An error that comes again and again counts once each time that the app is opened. */
  const known = new Set<string>()
  const listeners = new Set<() => void>()

  const change = (errors: ReadonlyArray<AppError>) => {
    waiting = errors
    // If it fails, they are only lost when the app closes before they are sent.
    attempt(() => {
      if (allowed === "yes") write(errors.length === 0 ? null : Schema.encodeSync(Waiting)(errors))
    }, undefined)
    for (const listener of listeners) listener()
  }

  const sendNow = async () => {
    clearTimeout(timer)
    timer = undefined
    if (allowed !== "yes" || sending || waiting.length === 0) return
    sending = true
    const sent = waiting
    const isDone = await send(sent).catch(() => false)
    sending = false
    if (!isDone) return
    change(waiting.filter((error) => !sent.includes(error)))
    if (waiting.length > 0) soon()
  }
  const soon = () => {
    timer ??= setTimeout(() => void sendNow(), SEND_AFTER)
  }

  return {
    add: (error: AppError) => {
      const { screen: _, ...same } = error
      const key = JSON.stringify(same)
      if (allowed === "no" || known.has(key) || waiting.length >= MOST_APP_ERRORS) return
      known.add(key)
      change([...waiting, error])
      if (allowed === "yes") soon()
    },
    /** When the app opens, and when it gets through again. */
    sendNow,
    allowed: () => allowed,
    /** Something went wrong, and nobody has asked them yet whether we may know. */
    asks: () => allowed === null && waiting.length > 0,
    /** Anything but a yes deletes what waits. Null is for whoever uses this phone next. */
    answer: (next: Allowed) => {
      if (next !== "yes") {
        clearTimeout(timer)
        timer = undefined
        known.clear()
        attempt(() => write(null), undefined)
        waiting = []
      }
      allowed = next
      attempt(() => allow(next), undefined)
      change(waiting)
      void sendNow()
    },
    onChange: (listener: () => void) => {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
  }
}
