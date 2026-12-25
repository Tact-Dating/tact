import { Duration, Schema } from "effect"
import { Language } from "./language.ts"
import { Square } from "./square.ts"

/** A point on the map. Only for places where people meet, never for where someone is. */
export const Spot = Schema.Struct({
  latitude: Schema.Finite.check(Schema.isBetween({ minimum: -90, maximum: 90 })),
  longitude: Schema.Finite.check(Schema.isBetween({ minimum: -180, maximum: 180 })),
})
export type Spot = typeof Spot.Type

const EARTH = 6_371_000

export const metersBetween = (a: Spot, b: Spot) => {
  const radians = (degrees: number) => (degrees * Math.PI) / 180
  const part =
    Math.sin(radians(b.latitude - a.latitude) / 2) ** 2 +
    Math.cos(radians(a.latitude)) *
      Math.cos(radians(b.latitude)) *
      Math.sin(radians(b.longitude - a.longitude) / 2) ** 2
  return 2 * EARTH * Math.asin(Math.min(1, Math.sqrt(part)))
}

/** Shorter words find too much. */
export const MIN_SEARCH_LENGTH = 2
export const MAX_SEARCH_LENGTH = 80

/** How often one person can ask while they type. Each time can cost money. */
export const SEARCH_LIMITS = [
  { searches: 60, within: Duration.minutes(1) },
  { searches: 400, within: Duration.days(1) },
] as const

/** Made by the phone. Everything someone types until they pick a place is one search. */
export const SearchId = Schema.String.check(Schema.isUUID())

export const PlaceSearch = Schema.Struct({
  text: Schema.String.check(
    Schema.isMinLength(MIN_SEARCH_LENGTH),
    Schema.isMaxLength(MAX_SEARCH_LENGTH),
  ),
  /** What the map shows, which is not where the person is. */
  near: Square,
  language: Language,
  search: SearchId,
})
export type PlaceSearch = typeof PlaceSearch.Type

/** An id from Google. */
export const FoundId = Schema.String.check(Schema.isPattern(/^[\w-]{1,400}$/))

export const FoundPlace = Schema.Struct({
  id: FoundId,
  name: Schema.String,
  /** The street and the city. Can be empty. */
  address: Schema.String,
})
export type FoundPlace = typeof FoundPlace.Type
