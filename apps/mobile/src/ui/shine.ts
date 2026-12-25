/** How long the screen takes to get bright or dark again, and its color with it. */
export const SHINES_FOR = 500
/** How often the brightness changes on the way. */
const STEP = 33

/** Slow at both ends. The color of the screen moves the same way. */
export const easeShine = (part: number) => {
  "worklet"
  return part < 0.5 ? 2 * part * part : 1 - 2 * (1 - part) * (1 - part)
}

export interface PhoneBrightness {
  readonly read: () => Promise<number>
  readonly set: (level: number) => Promise<void>
  /** Hands it back to the person, who had it at `own`. */
  readonly restore: (own: number) => Promise<void>
}

const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms))

/**
 * Makes the phone as bright as it can be while someone needs it, step by step, and gives
 * people their own brightness back. Outside of the app it is theirs at once: phones may
 * stop the app before any slow way back is over.
 */
export const makeShine = (phone: PhoneBrightness) => {
  let needed = 0
  let away = false
  /** What the person had. Null while nothing is changed. */
  let own: number | null = null
  let level = 0
  /** Only the last one that started goes on. */
  let latest = 0

  const go = async () => {
    const mine = ++latest
    if (away) return
    if (own === null) {
      if (needed === 0) return
      const found = await phone.read()
      if (mine !== latest) return
      own = found
      level = found
    }
    const from = level
    const to = needed > 0 ? 1 : own
    const start = Date.now()
    while (level !== to) {
      await sleep(STEP)
      if (mine !== latest) return
      const part = (Date.now() - start) / SHINES_FOR
      level = part >= 1 ? to : from + (to - from) * easeShine(part)
      await phone.set(level)
      if (mine !== latest) return
    }
    if (needed === 0) await giveBack()
  }
  const giveBack = async () => {
    if (own === null) return
    const was = own
    own = null
    await phone.restore(was)
  }
  const safely = (work: Promise<void>) =>
    work.catch((error: unknown) => console.warn("No brightness", error))

  return {
    /** Returns how to say that it isn't needed any more. */
    need: () => {
      needed += 1
      void safely(go())
      return () => {
        needed -= 1
        void safely(go())
      }
    },
    leave: () => {
      away = true
      latest += 1
      void safely(giveBack())
    },
    comeBack: () => {
      if (!away) return
      away = false
      void safely(go())
    },
  }
}
