import { Cause, Exit } from "effect"
import { type Action, type Entry, isWaiting } from "./actions.ts"
import type { Watch } from "./reach.ts"

/** So often something is tried while the server is there and still doesn't take it. */
const MOST_TRIES = 5

/** In milliseconds, doubling each time. */
const AGAIN_AFTER = 1000

/** The server never said anything about it, so it can still go through. */
const isLost = (error: unknown) =>
  typeof error === "object" &&
  error !== null &&
  "_tag" in error &&
  (error._tag === "RpcClientError" || error._tag === "GoodbyeLost")

/** Nobody should have to do these again only because the server stumbled. */
const isAboutSafety = ({ _tag }: Action) =>
  _tag === "Block" || _tag === "Report" || _tag === "Goodbye"

/** The server gave a reason, and it will give the same one next time. */
const hasReason = (error: unknown) =>
  typeof error === "object" && error !== null && "_tag" in error && !isLost(error)

/**
 * Sends one after the other, so that the last tap is also the last one the server gets. What
 * doesn't get through stays, and goes out when the internet is back. Answers with how to stop.
 */
export const runOutbox = <Sent>(options: {
  readonly entries: () => ReadonlyArray<Entry>
  readonly onEntries: (listener: () => void) => () => void
  readonly send: (action: Action) => Promise<Exit.Exit<Sent, unknown>>
  readonly watch: Pick<Watch, "now" | "onBack">
  readonly onSaved: (entry: Entry, sent: Sent) => void
  readonly onRefused: (entry: Entry, exit: Exit.Exit<Sent, unknown>) => void
}) => {
  const { entries, watch } = options
  let running = true
  /** Goes up when nobody waits for the answer to an earlier try any more. */
  let round = 0
  let isBusy = false
  let tries = 0
  let timer: ReturnType<typeof setTimeout> | undefined

  const next = async (): Promise<void> => {
    const entry = entries().find(isWaiting)
    if (!running || isBusy || entry === undefined || watch.now() !== "ok") return
    clearTimeout(timer)
    isBusy = true
    round += 1
    const mine = round
    const exit = await options.send(entry.action)
    if (!running || mine !== round) return
    isBusy = false
    // Signing out empties it.
    if (!entries().some(({ id }) => id === entry.id)) return next()
    if (Exit.isSuccess(exit)) {
      tries = 0
      options.onSaved(entry, exit.value)
      return next()
    }
    const error = Cause.squash(exit.cause)
    const canHelp = isLost(error) || (isAboutSafety(entry.action) && !hasReason(error))
    tries += 1
    if (canHelp && tries < MOST_TRIES) {
      timer = setTimeout(next, AGAIN_AFTER * 2 ** (tries - 1))
      return
    }
    tries = 0
    options.onRefused(entry, exit)
    return next()
  }

  const stopEntries = options.onEntries(() => {
    // Something that waits for its next try is not hurried by a tap somewhere else.
    if (tries === 0) void next()
  })
  const stopBack = watch.onBack((wasGone) => {
    if (wasGone) {
      // A try from before can hang for a minute.
      tries = 0
      isBusy = false
    }
    // Screens hear a moment later that all is well.
    clearTimeout(timer)
    timer = setTimeout(next, 0)
  })
  void next()
  return () => {
    running = false
    clearTimeout(timer)
    stopEntries()
    stopBack()
  }
}
