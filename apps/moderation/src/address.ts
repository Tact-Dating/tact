import { PhotoId, UserId } from "@tact/api"
import { Schema } from "effect"
import { useSyncExternalStore } from "react"

export type Place =
  | { readonly at: "queue" | "log" | "ai" }
  /** Kept copies of ended chats. With an id, that person is filled in already. */
  | { readonly at: "kept"; readonly id?: UserId }
  /** Hidden scores, on a test server. With an id, who comes next in the feed of that person. */
  | { readonly at: "scores"; readonly id?: UserId }
  | { readonly at: "case"; readonly id: UserId }
  | { readonly at: "photo"; readonly id: PhotoId }

const isUserId = Schema.is(UserId)
const isPhotoId = Schema.is(PhotoId)

/** Where the part of the address after "#" leads. */
export const placeOf = (hash: string): Place => {
  const [, at, id] = /^#\/([a-z]+)(?:\/([^/]+))?$/.exec(hash) ?? []
  if (at === "log" || at === "ai") return { at }
  if (at === "kept" || at === "scores") return isUserId(id) ? { at, id } : { at }
  if (at === "case" && isUserId(id)) return { at, id }
  if (at === "photo" && isPhotoId(id)) return { at, id }
  return { at: "queue" }
}

export const addressOf = (place: Place) =>
  "id" in place && place.id ? `#/${place.at}/${place.id}` : `#/${place.at}`

export const goTo = (place: Place) => {
  location.hash = addressOf(place)
}

const listen = (changed: () => void) => {
  addEventListener("hashchange", changed)
  return () => removeEventListener("hashchange", changed)
}

export const usePlace = () => placeOf(useSyncExternalStore(listen, () => location.hash))
