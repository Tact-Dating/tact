import { MAX_PLACE_LENGTH, type Spot } from "@tact/api"

/** A place that someone picked. Without a `spot` it is only what they typed. */
export interface PickedPlace {
  readonly name: string
  readonly spot: Spot | null
}

/** Names from a map can be longer than what fits into a date. */
export const asPlace = (name: string) => name.trim().slice(0, MAX_PLACE_LENGTH).trim()
