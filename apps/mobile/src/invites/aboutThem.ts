import type { FeedPerson } from "@tact/api"
import type { Texts } from "../texts/en.ts"

/** "31, 2 km away" */
export const ageAndPlace = ({ age, distance }: FeedPerson, texts: Texts) =>
  [String(age), ...(distance === null ? [] : [texts.feed.away(distance)])].join(", ")
