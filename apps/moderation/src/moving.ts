import { flushSync } from "react-dom"
import type { Place } from "./address.ts"

/** Another tab is next to this one. Everything else is further in, or back out. */
export type Way = "left" | "right" | "in" | "out"

const tabs: ReadonlyArray<Place["at"]> = ["todo", "find", "done"]

/** How many pages lie before this one, on the way from the list. */
const depthOf = (place: Place) => {
  switch (place.at) {
    case "todo":
    case "find":
    case "done":
      return 0
    case "settings":
    case "held":
      return 1
    case "ai":
    case "errors":
      return 2
    case "delete":
      return place.step === undefined ? 1 : 2
    case "scores":
      return place.id === undefined ? 2 : 3
    case "kept":
      return place.id === undefined ? 1 : 3
    case "compare":
      return place.step === undefined ? 3 : 4
    case "photo":
    case "missed":
    case "appeal":
      return place.step === undefined ? 1 : 2
    case "case":
      if (place.step === undefined) return 1
      return place.step === "all" || place.step === "choose" || place.step === "sexual" ? 2 : 3
    case "photos":
    case "locked":
    case "decided":
      return END
  }
}
/** Something is over there, so only the next question can follow. */
const END = 5

/** Which way the pages move from one place to another. */
export const wayBetween = (from: Place, to: Place): Way => {
  const [was, is] = [depthOf(from), depthOf(to)]
  if (was === 0 && is === 0) return tabs.indexOf(to.at) < tabs.indexOf(from.at) ? "left" : "right"
  // The next question comes from the same side as the one before.
  if (was === END && is > 0) return "in"
  if ("step" in from && "id" in to && from.at === to.at && from.id !== to.id) return "in"
  return is < was ? "out" : "in"
}

let running: ViewTransition | undefined

/** Draws the next page, and lets it take the place of the old one in a movement (style.css). */
export const move = (way: Way, draw: () => void) => {
  if (document.hidden || !("startViewTransition" in document)) return draw()
  const page = document.documentElement
  page.dataset.way = way
  const mine = document.startViewTransition(() => flushSync(draw))
  running = mine
  const over = () => {
    if (running !== mine) return
    running = undefined
    delete page.dataset.way
  }
  // It fails when the next one begins before it, or when the page gets hidden. Nothing is lost then.
  mine.ready.catch(() => {})
  mine.finished.then(over, over)
}

/** At once, because a movement shows a picture of the old page until it is over. */
export const stopMoving = () => running?.skipTransition()
