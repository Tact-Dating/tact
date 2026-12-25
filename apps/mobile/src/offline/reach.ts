/** Whether the app gets through to our server. */
export type Reach =
  | "ok"
  /** Something didn't get through, and the app is finding out why. Nobody hears about it yet. */
  | "checking"
  | "noInternet"
  /** The internet works, but our server doesn't answer. */
  | "down"

/** What one look at the network and the server says. */
export type Look = Exclude<Reach, "checking">

/** People don't hear about gaps that are shorter than this. In milliseconds. */
const QUIET = 3000

/** Before the next look. It takes longer each time. */
const waitBefore = (looks: number) => (looks === 0 ? 0 : Math.min(1000 * 2 ** (looks - 1), 15_000))

export interface Watch {
  readonly now: () => Reach
  readonly onChange: (listener: () => void) => () => void
  /**
   * Runs when the app gets through again, and everything that failed can be tried once more.
   * `wasGone` is false after a gap that nobody noticed.
   */
  readonly onBack: (listener: (wasGone: boolean) => void) => () => void
  /** Something didn't get through. */
  readonly trouble: () => void
  /** Something did, so there is no reason to wait. */
  readonly works: () => void
  /** The phone has another network now, or someone came back to the app. */
  readonly lookAgain: () => void
}

/**
 * Starts to look when something fails, and stops once the app gets through. A call that fails
 * although the server is there makes it wait longer each time, so that it can't go round and round.
 */
export const makeWatch = (look: () => Promise<Look>): Watch => {
  let reach: Reach = "ok"
  let looks = 0
  /** When it began, or null while everything is fine. */
  let since: number | null = null
  let timer: ReturnType<typeof setTimeout> | undefined
  /** Only the newest look counts. */
  let round = 0
  const listeners = new Set<() => void>()
  const waiting = new Set<(wasGone: boolean) => void>()

  const become = (next: Reach) => {
    if (next === reach) return
    reach = next
    for (const listener of listeners) listener()
  }

  const back = () => {
    if (since === null) return
    const wasGone = reach === "noInternet" || reach === "down"
    since = null
    round += 1
    clearTimeout(timer)
    // First, so that what failed is on its way again when screens hear that all is well.
    for (const listener of waiting) listener(wasGone)
    become("ok")
  }

  const plan = (wait: number) => {
    clearTimeout(timer)
    timer = setTimeout(lookNow, wait)
  }

  const lookNow = async () => {
    if (since === null) return
    clearTimeout(timer)
    round += 1
    const mine = round
    looks += 1
    const found = await look()
    if (mine !== round || since === null) return
    if (found === "ok") return back()
    const quiet = since + QUIET - Date.now()
    if (quiet > 0 && reach === "checking") {
      timer = setTimeout(() => {
        become(found)
        plan(waitBefore(looks))
      }, quiet)
      return
    }
    become(found)
    plan(waitBefore(looks))
  }

  const begin = (wait: number) => {
    if (since !== null) return
    since = Date.now()
    become("checking")
    plan(wait)
  }

  return {
    now: () => reach,
    onChange: (listener) => {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    onBack: (listener) => {
      waiting.add(listener)
      return () => void waiting.delete(listener)
    },
    trouble: () => begin(waitBefore(looks)),
    works: () => {
      looks = 0
      back()
    },
    lookAgain: () => {
      looks = 0
      if (since === null) begin(0)
      else void lookNow()
    },
  }
}
