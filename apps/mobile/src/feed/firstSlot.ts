import type { UserId } from "@tact/api"

type People = ReadonlyArray<{ readonly id: UserId }>

/**
 * Everyone in the feed has a slot, one below the other, and the end of the feed has
 * the last one. When people come and go, this tells the new slot of the first person,
 * so that whoever is in front stays there. If they are gone, the next one follows.
 */
export const firstSlot = (before: People, after: People, first: number, front: number) => {
  const placeOf = (at: number) => after.findIndex(({ id }) => id === before[at]?.id)
  for (let at = front - first; at < before.length; at++) {
    const now = placeOf(at)
    if (now >= 0) return front - now
  }
  for (let at = Math.min(front - first, before.length) - 1; at >= 0; at--) {
    const now = placeOf(at)
    if (now >= 0) return front - now - 1
  }
  return front
}
