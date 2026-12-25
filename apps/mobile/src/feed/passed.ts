import type { FeedPerson, UserId } from "@tact/api"

/**
 * Whom someone went past without a like, when they moved from one person to another. `to`
 * is null at the end of the feed. Going back skips nobody.
 */
export const passed = (
  people: ReadonlyArray<FeedPerson>,
  from: UserId | null,
  to: UserId | null,
  liked: Pick<ReadonlySet<UserId>, "has">,
): ReadonlyArray<UserId> => {
  const ids = people.map(({ id }) => id)
  const start = from === null ? -1 : ids.indexOf(from)
  const end = to === null ? ids.length : ids.indexOf(to)
  return start === -1 ? [] : ids.slice(start, Math.max(start, end)).filter((id) => !liked.has(id))
}
