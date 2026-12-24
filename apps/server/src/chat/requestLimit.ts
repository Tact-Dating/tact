import { REQUESTS_A_MINUTE, type UserId } from "@tact/api"
import { Clock, Duration, Effect } from "effect"

const MINUTE = Duration.toMillis(Duration.minutes(1))

/** Counts what each person asks of one chat, also what is never stored. */
export const makeRequestLimit = () => {
  const counts = new Map<UserId, { since: number; requests: number }>()
  return (userId: UserId) =>
    Effect.map(Clock.currentTimeMillis, (now) => {
      const current = counts.get(userId)
      if (current === undefined || now - current.since >= MINUTE) {
        counts.set(userId, { since: now, requests: 1 })
        return false
      }
      current.requests += 1
      return current.requests > REQUESTS_A_MINUTE
    })
}
