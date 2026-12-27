import { ASK_AT, type UserId } from "@tact/api"

/**
 * Whether it is time to ask for more people, when someone moved from one person to another. `to`
 * is null at the end of the feed. Going back asks for nobody.
 */
export const isNearEnd = (
  people: ReadonlyArray<{ readonly id: UserId }>,
  from: UserId | null,
  to: UserId | null,
) => {
  const placeOf = (id: UserId | null) =>
    id === null ? people.length : people.findIndex((person) => person.id === id)
  return from !== null && placeOf(to) > placeOf(from) && people.length - 1 - placeOf(to) <= ASK_AT
}
