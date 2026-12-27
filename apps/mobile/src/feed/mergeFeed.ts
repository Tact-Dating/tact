import type { Feed, FeedPerson, UserId } from "@tact/api"

/** Whom someone liked since the app was opened, and when. */
export type Liked = ReadonlyMap<UserId, number>

/** An answer of the server can be so much older than a like, in milliseconds. */
const LATE = 60_000

/**
 * Leaves out whoever the server shows again, because their chat has ended and both can choose
 * anew. A like that is still on its way stays.
 */
export const stillLiked = (
  liked: Liked,
  newest: ReadonlyArray<FeedPerson>,
  waiting: ReadonlySet<UserId>,
  now: number,
): Liked => {
  const back = new Set(newest.map(({ id }) => id))
  return new Map(
    [...liked].filter(([id, at]) => !back.has(id) || waiting.has(id) || at > now - LATE),
  )
}

/**
 * Whom the feed opens with: the first one they haven't gone past, or else the first of all. Never
 * its end, which would look like a mistake. Null only when nobody is there.
 */
export const opensWith = ({ people, gonePast }: Pick<Feed, "people" | "gonePast">): UserId | null =>
  (people.find(({ id }) => !gonePast.includes(id)) ?? people[0])?.id ?? null

/**
 * Puts a newer answer of the server into what is on the screen. Nobody changes
 * places, so the person someone looks at stays. Those they liked are not in the
 * server's answer any more, but stay here until the app is opened again. After enough people
 * for a day the server also names those from earlier again, and they belong in front.
 */
export const mergeFeed = (
  shown: ReadonlyArray<FeedPerson>,
  { people: newest, gonePast }: Pick<Feed, "people" | "gonePast">,
  liked: Liked,
): ReadonlyArray<FeedPerson> => {
  const left = new Map(newest.map((person) => [person.id, person]))
  const stay = shown.flatMap((person) => {
    const now = left.get(person.id)
    left.delete(person.id)
    return now ? [now] : liked.has(person.id) ? [person] : []
  })
  if (stay.length === 0) return newest
  const others = [...left.values()]
  const isEarlier = ({ id }: FeedPerson) => gonePast.includes(id)
  return [...others.filter(isEarlier), ...stay, ...others.filter((each) => !isEarlier(each))]
}
