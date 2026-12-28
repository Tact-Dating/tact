/** A second tap this soon is meant for the same window, which is still on its way up. */
const SAME_TAP = 1000

/**
 * For work that can take forever, like waiting for the phone to hand over a photo. New work can
 * always begin, and then nobody waits for the old one: it ends with null, whenever that is.
 */
export const latestOnly = () => {
  let number = 0
  let startedAt = Number.NEGATIVE_INFINITY
  return async <A>(work: () => Promise<A>): Promise<A | null> => {
    const now = Date.now()
    if (now - startedAt < SAME_TAP) return null
    startedAt = now
    number += 1
    const mine = number
    try {
      const result = await work()
      return mine === number ? result : null
    } catch (error) {
      if (mine === number) throw error
      return null
    } finally {
      // Whoever has closed the window can open it again at once.
      if (mine === number) startedAt = Number.NEGATIVE_INFINITY
    }
  }
}
