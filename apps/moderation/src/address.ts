import { DecisionId, PhotoId, UserId } from "@tact/api"
import { Schema } from "effect"
import { useSyncExternalStore } from "react"

const caseSteps = [
  /** Everything that is known about somebody. */
  "all",
  "choose",
  /** One of their photos or the video, to take it down. */
  "photos",
  /** Whether there is something sexual, about somebody who may be under 18. */
  "sexual",
  /** What they will read, for each measure. */
  "warning",
  "faceCheck",
  "closed",
  /** An appeal that came by email. */
  "email",
] as const
export type CaseStep = (typeof caseSteps)[number]

export type Place =
  | { readonly at: "todo" | "find" | "done" | "settings" | "ai" | "held" | "photos" }
  /** Copies of ended chats. With an id, it is clear whose. */
  | { readonly at: "kept"; readonly id?: UserId }
  /** Hidden scores, on a test server. With an id, who comes next in the feed of that person. */
  | { readonly at: "scores"; readonly id?: UserId }
  | { readonly at: "case"; readonly id: UserId; readonly step?: CaseStep }
  | { readonly at: "missed" | "appeal"; readonly id: UserId; readonly step?: "reads" }
  | { readonly at: "locked"; readonly id: UserId }
  | { readonly at: "photo"; readonly id: PhotoId; readonly step?: "why" }
  /** Something was decided, and can still be taken back. */
  | { readonly at: "decided"; readonly id: DecisionId }

const isUserId = Schema.is(UserId)
const isPhotoId = Schema.is(PhotoId)
const isDecisionId = Schema.is(DecisionId)
const isCaseStep = Schema.is(Schema.Literals(caseSteps))

/** Where the part of the address after "#" leads. */
export const placeOf = (hash: string): Place => {
  const [, at, id, step] = /^#\/([a-z]+)(?:\/([^/]+))?(?:\/([^/]+))?$/.exec(hash) ?? []
  switch (at) {
    case "find":
    case "done":
    case "settings":
    case "ai":
    case "held":
    case "photos":
      return { at }
    case "kept":
    case "scores":
      return isUserId(id) ? { at, id } : { at }
    case "case":
      if (isUserId(id)) return isCaseStep(step) ? { at, id, step } : { at, id }
      break
    case "missed":
    case "appeal":
      if (isUserId(id)) return step === "reads" ? { at, id, step } : { at, id }
      break
    case "locked":
      if (isUserId(id)) return { at, id }
      break
    case "photo":
      if (isPhotoId(id)) return step === "why" ? { at, id, step } : { at, id }
      break
    case "decided":
      if (isDecisionId(id)) return { at, id }
      break
  }
  return { at: "todo" }
}

export const addressOf = (place: Place) =>
  [
    "#",
    place.at,
    ...("id" in place && place.id ? [place.id] : []),
    ...("step" in place && place.step ? [place.step] : []),
  ].join("/")

export const goTo = (place: Place) => {
  location.hash = addressOf(place)
}

/** Without a way back to where the moderator is now, because it is over. */
export const goOnTo = (place: Place) => location.replace(addressOf(place))

const listen = (changed: () => void) => {
  addEventListener("hashchange", changed)
  return () => removeEventListener("hashchange", changed)
}

const hashNow = () => location.hash
export const usePlace = () => placeOf(useSyncExternalStore(listen, hashNow))
