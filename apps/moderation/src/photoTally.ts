import { useAtom } from "@effect/atom-react"
import type { AiOpinion, PersonVerdict } from "@tact/api/moderation"
import { Atom } from "effect/reactivity"
import { useCallback } from "react"

interface Tally {
  readonly up: number
  readonly down: number
  /** How many of them an AI looked at too, and how often it said the same. */
  readonly compared: number
  readonly agreed: number
}
const nothing: Tally = { up: 0, down: 0, compared: 0, agreed: 0 }

export const added = (tally: Tally, person: PersonVerdict, ai: AiOpinion | null): Tally => ({
  up: tally.up + (person === "refused" ? 0 : 1),
  down: tally.down + (person === "refused" ? 1 : 0),
  compared: tally.compared + (ai === null ? 0 : 1),
  agreed: tally.agreed + (ai?.verdict === person ? 1 : 0),
})

const tallyAtom = Atom.make(nothing).pipe(Atom.keepAlive)

/** The photos that were decided in a row, for the page after the last one. */
export const usePhotoTally = () => {
  const [tally, setTally] = useAtom(tallyAtom)
  const forget = useCallback(() => setTally(nothing), [setTally])
  const add = (person: PersonVerdict, ai: AiOpinion | null) =>
    setTally((now) => added(now, person, ai))
  return { tally, add, forget }
}
