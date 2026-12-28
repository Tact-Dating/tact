import type { PhotoId } from "@tact/api"
import type { Box, Seen } from "./comparer.ts"

/** One photo and what the phone saw in it. */
export interface Candidate {
  readonly id: PhotoId
  /** Its number on the profile. */
  readonly photo: number
  readonly uri: string
  readonly seen: Seen
  /** The own one. "ask" while there are several, and null when there is none to compare. */
  readonly face: Box | "ask" | "skipped" | null
}
type WithFace = Candidate & { readonly face: Box }
export const hasFace = (each: Candidate): each is WithFace =>
  each.face !== null && typeof each.face === "object"

export type Trouble = "notLoaded" | "notSeen" | "expired"
export type Step =
  | { readonly at: "consent" | "loading" | "scan" | "comparing" | "result" }
  | { readonly at: "which"; readonly asked: Candidate }
  | { readonly at: "trouble"; readonly trouble: Trouble }
  | { readonly at: "notSaved"; readonly code: string; readonly photos: ReadonlyArray<PhotoId> }

/** One comparison, from the consent to the result. */
export interface Comparison {
  readonly step: Step
  readonly candidates: ReadonlyArray<Candidate>
  /**
   * Photos that match already and show nobody else. They stand in for the camera, so that nobody
   * has to look into it again for each new photo.
   */
  readonly known: ReadonlyArray<string>
  /** Photos without a match that their owner wants to keep. */
  readonly kept: ReadonlyArray<PhotoId>
}

export const candidateOf = (id: PhotoId, photo: number, uri: string, seen: Seen): Candidate => ({
  id,
  photo,
  uri,
  seen,
  face: seen.faces.length > 1 ? "ask" : (seen.faces[0] ?? null),
})

/** What comes after looking for faces, and after each answer to which one is theirs. */
export const nextStep = ({ candidates, known }: Comparison): Step => {
  const asked = candidates.find(({ face }) => face === "ask")
  if (asked !== undefined) return { at: "which", asked }
  // Without a face to compare, nobody has to look into the camera.
  if (!candidates.some(hasFace)) return { at: "result" }
  return { at: known.length > 0 ? "comparing" : "scan" }
}

export const withFace = (
  candidates: ReadonlyArray<Candidate>,
  asked: Candidate,
  face: Box | "skipped",
) => candidates.map((each) => (each.id === asked.id ? { ...each, face } : each))

/** What to tell the owner about photos without a match. */
export const unmatchedOf = (
  candidates: ReadonlyArray<Candidate>,
  matched: ReadonlyArray<PhotoId>,
) => candidates.filter(({ id, face }) => face !== "skipped" && !matched.includes(id))
