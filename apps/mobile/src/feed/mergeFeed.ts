import type { FeedPerson, UserId } from "@tact/api"

/**
 * Puts a newer answer of the server into what is on the screen. Nobody changes
 * places, so the person someone looks at stays. Those they liked are not in the
 * server's answer any more, but stay here until the app is opened again.
 */
export const mergeFeed = (
  shown: ReadonlyArray<FeedPerson>,
  newest: ReadonlyArray<FeedPerson>,
  liked: ReadonlySet<UserId>,
): ReadonlyArray<FeedPerson> => {
  const left = new Map(newest.map((person) => [person.id, person]))
  const stay = shown.flatMap((person) => {
    const now = left.get(person.id)
    left.delete(person.id)
    return now ? [now] : liked.has(person.id) ? [person] : []
  })
  return [...stay, ...left.values()]
}
